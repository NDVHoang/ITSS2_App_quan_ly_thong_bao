-- Rollback script for Nhịp Học Realtime Demo (ITSS2)
-- Scope: ONLY removes nhiphoc_* objects. Safe on a shared Supabase database.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'nhiphoc_messages'
    ) THEN
      ALTER PUBLICATION supabase_realtime DROP TABLE public.nhiphoc_messages;
    END IF;

    IF EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'nhiphoc_rooms'
    ) THEN
      ALTER PUBLICATION supabase_realtime DROP TABLE public.nhiphoc_rooms;
    END IF;
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.nhiphoc_close_room(uuid);
DROP FUNCTION IF EXISTS public.nhiphoc_reject_sender(uuid);
DROP FUNCTION IF EXISTS public.nhiphoc_approve_sender(uuid);
DROP FUNCTION IF EXISTS public.nhiphoc_request_pairing(text, text, text);

DROP TABLE IF EXISTS public.nhiphoc_messages;
DROP TABLE IF EXISTS public.nhiphoc_rooms;
