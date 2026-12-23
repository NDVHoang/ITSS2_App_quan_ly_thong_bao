-- Nhịp Học Realtime Demo Migration (ITSS2)
-- Scope: ONLY creates new nhiphoc_* objects. Does NOT touch any existing tables,
-- policies, triggers, functions, auth config, or storage of other applications.

CREATE TABLE IF NOT EXISTS public.nhiphoc_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code text NOT NULL UNIQUE CHECK (
    char_length(room_code) BETWEEN 6 AND 24
    AND room_code ~ '^[A-Z0-9-]+$'
  ),
  pair_secret text NOT NULL CHECK (char_length(pair_secret) BETWEEN 16 AND 64),
  receiver_id uuid NOT NULL,
  pending_sender_id uuid,
  pending_sender_label text CHECK (
    pending_sender_label IS NULL OR char_length(pending_sender_label) <= 60
  ),
  sender_id uuid,
  status text NOT NULL DEFAULT 'waiting' CHECK (
    status IN ('waiting', 'pending_approval', 'paired', 'closed')
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '4 hours'),
  CHECK (expires_at > created_at),
  CHECK (sender_id IS NULL OR sender_id <> receiver_id),
  CHECK (pending_sender_id IS NULL OR pending_sender_id <> receiver_id)
);

CREATE TABLE IF NOT EXISTS public.nhiphoc_messages (
  id uuid PRIMARY KEY,
  room_id uuid NOT NULL REFERENCES public.nhiphoc_rooms(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('preset', 'custom')),
  preset_id text CHECK (
    (event_type = 'preset' AND preset_id IN (
      'normal_zalo',
      'urgent_room',
      'assignment_clear',
      'assignment_vague',
      'deadline_conflict'
    ))
    OR (event_type = 'custom' AND preset_id IS NULL)
  ),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (octet_length(payload::text) <= 24576),
  status text NOT NULL DEFAULT 'sent' CHECK (
    status IN ('sent', 'received', 'processed', 'filtered', 'failed')
  ),
  error_message text CHECK (
    error_message IS NULL OR char_length(error_message) <= 500
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  received_at timestamptz,
  processed_at timestamptz
);

CREATE INDEX IF NOT EXISTS nhiphoc_rooms_receiver_idx
  ON public.nhiphoc_rooms (receiver_id, status);

CREATE INDEX IF NOT EXISTS nhiphoc_rooms_sender_idx
  ON public.nhiphoc_rooms (sender_id)
  WHERE sender_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS nhiphoc_rooms_expires_idx
  ON public.nhiphoc_rooms (expires_at);

CREATE INDEX IF NOT EXISTS nhiphoc_messages_room_created_idx
  ON public.nhiphoc_messages (room_id, created_at ASC);

CREATE INDEX IF NOT EXISTS nhiphoc_messages_room_status_idx
  ON public.nhiphoc_messages (room_id, status);

ALTER TABLE public.nhiphoc_rooms REPLICA IDENTITY FULL;
ALTER TABLE public.nhiphoc_messages REPLICA IDENTITY FULL;

ALTER TABLE public.nhiphoc_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nhiphoc_messages ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.nhiphoc_rooms FROM anon;
REVOKE ALL ON public.nhiphoc_messages FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nhiphoc_rooms TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nhiphoc_messages TO authenticated;

-- RLS Policies for public.nhiphoc_rooms
DROP POLICY IF EXISTS nhiphoc_rooms_select_participant ON public.nhiphoc_rooms;
CREATE POLICY nhiphoc_rooms_select_participant
  ON public.nhiphoc_rooms
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = receiver_id
    OR auth.uid() = sender_id
    OR auth.uid() = pending_sender_id
  );

DROP POLICY IF EXISTS nhiphoc_rooms_insert_receiver ON public.nhiphoc_rooms;
CREATE POLICY nhiphoc_rooms_insert_receiver
  ON public.nhiphoc_rooms
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = receiver_id
    AND sender_id IS NULL
    AND pending_sender_id IS NULL
    AND status = 'waiting'
    AND expires_at > now()
    AND expires_at <= now() + interval '12 hours'
  );

DROP POLICY IF EXISTS nhiphoc_rooms_update_receiver ON public.nhiphoc_rooms;
CREATE POLICY nhiphoc_rooms_update_receiver
  ON public.nhiphoc_rooms
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = receiver_id)
  WITH CHECK (auth.uid() = receiver_id);

DROP POLICY IF EXISTS nhiphoc_rooms_delete_receiver ON public.nhiphoc_rooms;
CREATE POLICY nhiphoc_rooms_delete_receiver
  ON public.nhiphoc_rooms
  FOR DELETE
  TO authenticated
  USING (auth.uid() = receiver_id);

-- RLS Policies for public.nhiphoc_messages
DROP POLICY IF EXISTS nhiphoc_messages_select_participant ON public.nhiphoc_messages;
CREATE POLICY nhiphoc_messages_select_participant
  ON public.nhiphoc_messages
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.nhiphoc_rooms r
      WHERE r.id = room_id
        AND (r.receiver_id = auth.uid() OR r.sender_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS nhiphoc_messages_insert_paired_sender ON public.nhiphoc_messages;
CREATE POLICY nhiphoc_messages_insert_paired_sender
  ON public.nhiphoc_messages
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND status = 'sent'
    AND received_at IS NULL
    AND processed_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.nhiphoc_rooms r
      WHERE r.id = room_id
        AND r.sender_id = auth.uid()
        AND r.status = 'paired'
        AND r.expires_at > now()
    )
  );

DROP POLICY IF EXISTS nhiphoc_messages_update_receiver ON public.nhiphoc_messages;
CREATE POLICY nhiphoc_messages_update_receiver
  ON public.nhiphoc_messages
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.nhiphoc_rooms r
      WHERE r.id = room_id
        AND r.receiver_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.nhiphoc_rooms r
      WHERE r.id = room_id
        AND r.receiver_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS nhiphoc_messages_delete_receiver ON public.nhiphoc_messages;
CREATE POLICY nhiphoc_messages_delete_receiver
  ON public.nhiphoc_messages
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.nhiphoc_rooms r
      WHERE r.id = room_id
        AND r.receiver_id = auth.uid()
    )
  );

-- RPC: Sender requests pairing (never self-approves)
CREATE OR REPLACE FUNCTION public.nhiphoc_request_pairing(
  p_room_code text,
  p_pair_secret text DEFAULT NULL,
  p_sender_label text DEFAULT NULL
)
RETURNS TABLE (
  room_id uuid,
  room_code text,
  status text,
  expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text := upper(trim(coalesce(p_room_code, '')));
  v_label text := left(coalesce(nullif(trim(p_sender_label), ''), 'Điện thoại điều khiển'), 60);
  v_room public.nhiphoc_rooms%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Chưa xác thực phiên realtime.';
  END IF;

  IF char_length(v_code) < 6 OR char_length(v_code) > 24 THEN
    RAISE EXCEPTION 'Mã phòng không hợp lệ.';
  END IF;

  SELECT *
  INTO v_room
  FROM public.nhiphoc_rooms r
  WHERE r.room_code = v_code
    AND r.status IN ('waiting', 'pending_approval', 'paired')
    AND r.expires_at > now()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy phòng đang mở hoặc phòng đã hết hạn.';
  END IF;

  IF v_room.receiver_id = v_uid THEN
    RAISE EXCEPTION 'Thiết bị nhận không thể tự ghép nối làm thiết bị gửi trong cùng phiên.';
  END IF;

  IF p_pair_secret IS NOT NULL AND trim(p_pair_secret) <> '' AND v_room.pair_secret <> trim(p_pair_secret) THEN
    RAISE EXCEPTION 'Mã xác thực ghép nối không khớp.';
  END IF;

  -- If this sender is already paired to this room, return current status idempotently.
  IF v_room.status = 'paired' AND v_room.sender_id = v_uid THEN
    RETURN QUERY SELECT v_room.id, v_room.room_code, v_room.status, v_room.expires_at;
    RETURN;
  END IF;

  IF v_room.status = 'paired' AND v_room.sender_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Phòng này đã được ghép nối với một thiết bị khác.';
  END IF;

  IF v_room.status = 'pending_approval' AND v_room.pending_sender_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Phòng này đang có một yêu cầu ghép nối khác chờ duyệt.';
  END IF;

  UPDATE public.nhiphoc_rooms
  SET
    pending_sender_id = v_uid,
    pending_sender_label = v_label,
    status = 'pending_approval',
    updated_at = now()
  WHERE id = v_room.id
  RETURNING * INTO v_room;

  RETURN QUERY SELECT v_room.id, v_room.room_code, v_room.status, v_room.expires_at;
END;
$$;

-- RPC: Receiver approves pending sender
CREATE OR REPLACE FUNCTION public.nhiphoc_approve_sender(p_room_id uuid)
RETURNS public.nhiphoc_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_room public.nhiphoc_rooms%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Chưa xác thực phiên realtime.';
  END IF;

  UPDATE public.nhiphoc_rooms
  SET
    sender_id = pending_sender_id,
    pending_sender_id = NULL,
    status = 'paired',
    updated_at = now()
  WHERE id = p_room_id
    AND receiver_id = v_uid
    AND status = 'pending_approval'
    AND pending_sender_id IS NOT NULL
    AND expires_at > now()
  RETURNING * INTO v_room;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không có yêu cầu ghép nối hợp lệ để duyệt.';
  END IF;

  RETURN v_room;
END;
$$;

-- RPC: Receiver rejects pending sender
CREATE OR REPLACE FUNCTION public.nhiphoc_reject_sender(p_room_id uuid)
RETURNS public.nhiphoc_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_room public.nhiphoc_rooms%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Chưa xác thực phiên realtime.';
  END IF;

  UPDATE public.nhiphoc_rooms
  SET
    pending_sender_id = NULL,
    pending_sender_label = NULL,
    status = 'waiting',
    updated_at = now()
  WHERE id = p_room_id
    AND receiver_id = v_uid
    AND status = 'pending_approval'
  RETURNING * INTO v_room;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy yêu cầu ghép nối cần từ chối.';
  END IF;

  RETURN v_room;
END;
$$;

-- RPC: Receiver closes room and purges session messages
CREATE OR REPLACE FUNCTION public.nhiphoc_close_room(p_room_id uuid)
RETURNS public.nhiphoc_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_room public.nhiphoc_rooms%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Chưa xác thực phiên realtime.';
  END IF;

  SELECT *
  INTO v_room
  FROM public.nhiphoc_rooms
  WHERE id = p_room_id
    AND receiver_id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy phòng thuộc quyền quản lý của bạn.';
  END IF;

  DELETE FROM public.nhiphoc_messages WHERE room_id = p_room_id;

  -- Keep sender_id so the paired sender receives the status='closed' Postgres Changes event via RLS.
  -- Message inserts remain blocked because status <> 'paired'.
  UPDATE public.nhiphoc_rooms
  SET
    status = 'closed',
    pending_sender_id = NULL,
    pending_sender_label = NULL,
    updated_at = now()
  WHERE id = p_room_id
  RETURNING * INTO v_room;

  RETURN v_room;
END;
$$;

REVOKE ALL ON FUNCTION public.nhiphoc_request_pairing(text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.nhiphoc_approve_sender(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.nhiphoc_reject_sender(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.nhiphoc_close_room(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.nhiphoc_request_pairing(text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.nhiphoc_approve_sender(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.nhiphoc_reject_sender(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.nhiphoc_close_room(uuid) TO authenticated;

-- Safely add ONLY nhiphoc_* tables to existing supabase_realtime publication
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'nhiphoc_rooms'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.nhiphoc_rooms;
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'nhiphoc_messages'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.nhiphoc_messages;
    END IF;
  END IF;
END $$;
