import { expect, test, type BrowserContext, type WebSocketRoute } from '@playwright/test';
import { inputDate, reminderTime, type Store } from '../src/model';

const REALTIME_KEY = 'nhip-hoc-realtime-mvp-v2';
const NORMAL_KEY = 'nhip-hoc-mvp-v2';

class MockBroadcastHub {
  clients = new Set<{
    ws: WebSocketRoute;
    topics: Set<string>;
    presenceKey: string | null;
    presenceMeta: Record<string, unknown> | null;
  }>();

  sendPresenceState(topic: string) {
    const state: Record<string, { metas: Record<string, unknown>[] }> = {};
    for (const c of this.clients) {
      if (!c.topics.has(topic) || !c.presenceKey || !c.presenceMeta) continue;
      state[c.presenceKey] = { metas: [c.presenceMeta] };
    }
    const msg = JSON.stringify([null, null, topic, 'presence_state', state]);
    for (const c of this.clients) {
      if (!c.topics.has(topic)) continue;
      try {
        c.ws.send(msg);
      } catch {
        /* closed */
      }
    }
  }

  async attach(context: BrowserContext) {
    await context.routeWebSocket(/mock-nhiphoc\.supabase\.co\/realtime\/v1\/websocket/, ws => {
      const client = {
        ws,
        topics: new Set<string>(),
        presenceKey: null as string | null,
        presenceMeta: null as Record<string, unknown> | null,
      };
      this.clients.add(client);

      ws.onMessage(raw => {
        if (typeof raw !== 'string') {
          // Decode Supabase realtime-js v2 binary userBroadcastPush (kind === 3)
          const buf = Buffer.from(raw);
          if (buf.length > 7 && buf[0] === 3) {
            const joinLen = buf[1];
            const refLen = buf[2];
            const topicLen = buf[3];
            const evLen = buf[4];
            const metaLen = buf[5];
            let pos = 7;
            const joinRef = buf.subarray(pos, pos + joinLen).toString('utf8') || null;
            pos += joinLen;
            const ref = buf.subarray(pos, pos + refLen).toString('utf8') || null;
            pos += refLen;
            const topic = buf.subarray(pos, pos + topicLen).toString('utf8');
            pos += topicLen;
            const userEvent = buf.subarray(pos, pos + evLen).toString('utf8');
            pos += evLen + metaLen;
            const userPayload = JSON.parse(buf.subarray(pos).toString('utf8'));
            ws.send(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} }]));
            const forward = JSON.stringify([
              null,
              null,
              topic,
              'broadcast',
              { type: 'broadcast', event: userEvent, payload: userPayload },
            ]);
            for (const other of this.clients) {
              if (other === client || !other.topics.has(topic)) continue;
              try {
                other.ws.send(forward);
              } catch {
                /* closed */
              }
            }
          }
          return;
        }
        const text = raw;
        let parsed: unknown;
        try {
          parsed = JSON.parse(text);
        } catch {
          return;
        }

        let joinRef: string | null = null;
        let ref: string | null = null;
        let topic = '';
        let event = '';
        let payload: Record<string, unknown> = {};

        if (Array.isArray(parsed)) {
          [joinRef, ref, topic, event, payload] = parsed as [
            string | null,
            string | null,
            string,
            string,
            Record<string, unknown>,
          ];
        } else if (parsed && typeof parsed === 'object') {
          const obj = parsed as Record<string, unknown>;
          joinRef = (obj.join_ref as string) ?? null;
          ref = (obj.ref as string) ?? null;
          topic = String(obj.topic || '');
          event = String(obj.event || '');
          payload = (obj.payload as Record<string, unknown>) || {};
        }

        const reply = (resp: Record<string, unknown>) => {
          ws.send(JSON.stringify([joinRef, ref, topic, 'phx_reply', resp]));
        };

        if (event === 'heartbeat' || event === 'access_token') {
          reply({ status: 'ok', response: {} });
          return;
        }

        if (event === 'phx_join') {
          client.topics.add(topic);
          const cfg = (payload.config as { presence?: { key?: string } } | undefined) || {};
          if (cfg.presence?.key) client.presenceKey = cfg.presence.key;
          reply({ status: 'ok', response: {} });
          this.sendPresenceState(topic);
          return;
        }

        if (event === 'phx_leave') {
          client.topics.delete(topic);
          reply({ status: 'ok', response: {} });
          this.sendPresenceState(topic);
          return;
        }

        if (event === 'presence' && payload.event === 'track') {
          client.presenceMeta = (payload.payload as Record<string, unknown>) || {};
          reply({ status: 'ok', response: {} });
          this.sendPresenceState(topic);
          return;
        }

        if (event === 'broadcast') {
          reply({ status: 'ok', response: {} });
          const forward = JSON.stringify([null, null, topic, 'broadcast', payload]);
          for (const other of this.clients) {
            if (other === client || !other.topics.has(topic)) continue;
            try {
              other.ws.send(forward);
            } catch {
              /* closed */
            }
          }
        }
      });

      ws.onClose(() => {
        const leftTopics = [...client.topics];
        this.clients.delete(client);
        for (const t of leftTopics) this.sendPresenceState(t);
      });
    });
  }
}

test.describe('Realtime Broadcast (1 Sender -> Toàn bộ Receiver, không cần mã phòng)', () => {
  test('1 Sender phát đồng thời tới nhiều Receiver (cả /?realtime=1 và / thường), đủ 7 preset, đối chiếu deadline thật ở preset 07, localStorage độc lập', async ({
    browser,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'desktop',
      'Chạy kịch bản nhiều thiết bị trên project desktop (Sender tự tạo viewport mobile 390x844)',
    );

    const hub = new MockBroadcastHub();
    const rxMainCtx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const rxGuestCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
    const senderCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    await hub.attach(rxMainCtx);
    await hub.attach(rxGuestCtx);
    await hub.attach(senderCtx);

    const receiver = await rxMainCtx.newPage();
    const guest = await rxGuestCtx.newPage();
    const sender = await senderCtx.newPage();

    // Receiver 1 (projector): /?realtime=1#/s01 -> clean session, auto-connects with ZERO code
    await receiver.goto('/?realtime=1#/s01');
    const unconfigured = await receiver.getByText('Chưa cấu hình').isVisible().catch(() => false);
    if (unconfigured) {
      await sender.goto('/#/sender');
      await expect(sender.getByText('Chưa cấu hình Supabase Realtime')).toBeVisible();
      await rxMainCtx.close();
      await rxGuestCtx.close();
      await senderCtx.close();
      return;
    }

    await receiver.getByRole('button', { name: 'Tiếp tục' }).click();
    await expect(receiver.getByText('Đang nghe Sender')).toBeVisible();

    // Receiver 2 (classmate/teacher opening normal URL /): auto-connects after onboarding with ZERO code
    await guest.goto('/');
    await guest.getByRole('button', { name: 'Để sau', exact: true }).click();

    // Sender opens /#/sender -> immediately ready, sees 2 receivers online!
    await sender.goto('/#/sender');
    expect(await sender.locator('.phone-frame').count()).toBe(0);
    await expect(sender.getByText('Sẵn sàng phát')).toBeVisible();
    await expect(sender.getByTestId('sender-receiver-count')).toContainText('2 thiết bị nhận đang online');

    const dismissBanners = async (p: typeof receiver) => {
      while (await p.getByRole('button', { name: 'Đóng thông báo' }).isVisible().catch(() => false)) {
        await p.getByRole('button', { name: 'Đóng thông báo' }).click();
      }
    };

    // Scene 01: Gửi cả cảnh (01 + 02) -> BOTH receiver and guest get them!
    await sender.getByTestId('send-scene-01').click();
    await expect(sender.getByTestId('sender-progress')).toHaveText('2/7 tin đã nhận');

    const rxStore1 = await receiver.evaluate(k => JSON.parse(localStorage.getItem(k)!) as Store, REALTIME_KEY);
    const guestStore1 = await guest.evaluate(k => JSON.parse(localStorage.getItem(k)!) as Store, NORMAL_KEY);
    // 5 seeded past notices + 2 new broadcast notices = 7 (0 pending suggestions initially)
    expect(rxStore1.notices).toHaveLength(7);
    expect(rxStore1.suggestions).toHaveLength(0);
    expect(guestStore1.notices).toHaveLength(7);

    // Scene 02: Preset 03 (Urgent room change)
    await sender.getByTestId('preset-demo-urgent-room-change').click();
    await expect(sender.getByTestId('sender-progress')).toHaveText('3/7 tin đã nhận');

    // Scene 03: Preset 04 (Web assignment) + Preset 05 (Noise slides)
    await sender.getByTestId('preset-demo-web-assignment').click();
    await expect(sender.getByTestId('sender-progress')).toHaveText('4/7 tin đã nhận');
    await sender.getByTestId('preset-demo-class-slides').click();
    await expect(sender.getByTestId('sender-progress')).toHaveText('5/7 tin đã nhận');

    // Save Web task on Receiver 1 (8h reminder)
    await dismissBanners(receiver);
    await receiver.locator('.suggestions-disclosure').evaluate((el: HTMLDetailsElement) => {
      el.open = true;
    });
    await receiver.locator('.suggestion-card').filter({ hasText: 'Bài tập 03' }).click();
    await receiver.getByLabel('8 giờ').check();
    await receiver.getByRole('button', { name: 'Lưu nhiệm vụ' }).click();

    const initialWebDeadline = (
      await receiver.evaluate(k => JSON.parse(localStorage.getItem(k)!) as Store, REALTIME_KEY)
    ).tasks.find(t => t.mon_hoc === 'Công nghệ Web')!.thoi_gian;

    // Scene 04: Preset 06 (Japanese vague deadline) -> enter 08:00 day+2, 1-day reminder, save
    await sender.getByTestId('preset-demo-japanese-ambiguous-deadline').click();
    await expect(sender.getByTestId('sender-progress')).toHaveText('6/7 tin đã nhận');
    await dismissBanners(receiver);
    await receiver.locator('.suggestions-disclosure').evaluate((el: HTMLDetailsElement) => {
      el.open = true;
    });
    await receiver.locator('.suggestion-card').filter({ hasText: 'bài 12' }).click();
    await receiver.getByLabel('Hạn nộp').fill(`${inputDate(Date.now() + 2 * 86400000).slice(0, 10)}T08:00`);
    await receiver.getByLabel('1 ngày').check();
    await receiver.getByRole('button', { name: 'Lưu nhiệm vụ' }).click();

    // Scene 05: Preset 07 (Web deadline conflict via Gmail)
    await sender.getByTestId('preset-demo-web-deadline-update').click();
    await expect(sender.getByTestId('sender-progress')).toHaveText('7/7 tin đã nhận');
    await dismissBanners(receiver);
    await expect(receiver.getByText('Hạn cần đối chiếu')).toBeVisible();
    await receiver.locator('.review-link-row').first().click();
    await receiver.getByRole('button', { name: 'Chấp nhận hạn mới' }).click();

    const rxFinal = await receiver.evaluate(k => JSON.parse(localStorage.getItem(k)!) as Store, REALTIME_KEY);
    // 3 seeded completed past tasks + 2 active tasks (Web + Japanese) = 5 total, 2 active
    expect(rxFinal.tasks.filter(t => !t.completed)).toHaveLength(2);
    const webTask = rxFinal.tasks.find(t => t.mon_hoc === 'Công nghệ Web')!;
    expect(webTask.thoi_gian).not.toBe(initialWebDeadline);
    expect(webTask.nhac_truoc_gio).toBe(8);
    expect(reminderTime(webTask)).toBe(Date.parse(webTask.thoi_gian) - 8 * 3600000);

    // Guest's localStorage remained completely untouched by Receiver 1's saves (0 active tasks)
    const guestFinal = await guest.evaluate(k => JSON.parse(localStorage.getItem(k)!) as Store, NORMAL_KEY);
    expect(guestFinal.tasks.filter(t => !t.completed)).toHaveLength(0);

    await rxMainCtx.close();
    await rxGuestCtx.close();
    await senderCtx.close();
  });
});
