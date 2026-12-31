-- ============================================================================
-- NORZIFY MASTER SECURITY LOCKDOWN (ALL TABLES + STORAGE + ANTI-SPAM)
-- Run this ENTIRE script once in Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================

-- Helper: drop every existing policy on a table before recreating strict ones
CREATE OR REPLACE FUNCTION pg_temp.drop_all_policies(p_schema text, p_table text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE pol RECORD;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = p_schema AND table_name = p_table
  ) THEN
    FOR pol IN
      SELECT policyname FROM pg_policies
      WHERE schemaname = p_schema AND tablename = p_table
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', pol.policyname, p_schema, p_table);
    END LOOP;
  END IF;
END $$;

-- ============================================================================
-- 1. PROFILES: case-insensitive unique username + hide email + owner-only write
-- ============================================================================
DO $$
DECLARE rec RECORD;
BEGIN
  FOR rec IN
    SELECT id, username,
           ROW_NUMBER() OVER (PARTITION BY lower(trim(username)) ORDER BY created_at ASC, id ASC) AS rn
    FROM public.profiles
    WHERE username IS NOT NULL
  LOOP
    IF rec.rn > 1 THEN
      UPDATE public.profiles
      SET username = lower(trim(rec.username)) || '_' || substr(rec.id::text, 1, 6)
      WHERE id = rec.id;
    END IF;
  END LOOP;
END $$;

UPDATE public.profiles
SET username = lower(trim(username))
WHERE username IS NOT NULL AND username <> lower(trim(username));

CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_key
  ON public.profiles (lower(username));

CREATE OR REPLACE FUNCTION public.normalize_profile_username()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.username IS NOT NULL THEN
    NEW.username := lower(trim(NEW.username));
    IF length(NEW.username) < 2 OR length(NEW.username) > 32 THEN
      RAISE EXCEPTION 'Username must be 2..32 chars';
    END IF;
    IF NEW.username !~ '^[a-z0-9._-]+$' THEN
      RAISE EXCEPTION 'Username has invalid characters';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_normalize_profile_username ON public.profiles;
CREATE TRIGGER trg_normalize_profile_username
  BEFORE INSERT OR UPDATE OF username ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.normalize_profile_username();

-- Hide email column from anon & authenticated (stops email scraping & UUID lookup by email)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'email'
  ) THEN
    REVOKE SELECT (email) ON public.profiles FROM anon, authenticated;
  END IF;
END $$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
SELECT pg_temp.drop_all_policies('public', 'profiles');

CREATE POLICY "profiles_select_own"
  ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid());

CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());

CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- ============================================================================
-- 2. FRIENDSHIPS: pending-only INSERT, addressee-only UPDATE, anti-spam cap
-- ============================================================================
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
SELECT pg_temp.drop_all_policies('public', 'friendships');

CREATE POLICY "friendships_select"
  ON public.friendships FOR SELECT TO authenticated
  USING (
    requester_id = auth.uid()
    OR addressee_id = auth.uid()
    OR status = 'accepted'
  );

CREATE POLICY "friendships_insert_pending_only"
  ON public.friendships FOR INSERT TO authenticated
  WITH CHECK (
    requester_id = auth.uid()
    AND addressee_id <> auth.uid()
    AND status = 'pending'
  );

CREATE POLICY "friendships_update_addressee_only"
  ON public.friendships FOR UPDATE TO authenticated
  USING (addressee_id = auth.uid())
  WITH CHECK (
    addressee_id = auth.uid()
    AND status IN ('accepted', 'declined')
  );

CREATE POLICY "friendships_delete_participant"
  ON public.friendships FOR DELETE TO authenticated
  USING (requester_id = auth.uid() OR addressee_id = auth.uid());

CREATE OR REPLACE FUNCTION public.guard_friendships()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE pending_cnt int;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT count(*) INTO pending_cnt
    FROM public.friendships
    WHERE requester_id = NEW.requester_id AND status = 'pending';
    IF pending_cnt >= 30 THEN
      RAISE EXCEPTION 'Too many pending friend requests';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.requester_id <> OLD.requester_id OR NEW.addressee_id <> OLD.addressee_id THEN
      RAISE EXCEPTION 'Cannot change friendship participants';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_friendships ON public.friendships;
CREATE TRIGGER trg_guard_friendships
  BEFORE INSERT OR UPDATE ON public.friendships
  FOR EACH ROW EXECUTE FUNCTION public.guard_friendships();

-- ============================================================================
-- 3. CLOUD_PLAYLISTS: strict owner write + max 150 playlists anti-spam cap
-- ============================================================================
ALTER TABLE public.cloud_playlists ENABLE ROW LEVEL SECURITY;
SELECT pg_temp.drop_all_policies('public', 'cloud_playlists');

CREATE POLICY "cloud_playlists_select"
  ON public.cloud_playlists FOR SELECT TO authenticated
  USING (
    owner_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.playlist_shares ps
      WHERE ps.playlist_id = cloud_playlists.id
        AND ps.friend_id = auth.uid()
    )
  );

CREATE POLICY "cloud_playlists_insert_own"
  ON public.cloud_playlists FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "cloud_playlists_update_own"
  ON public.cloud_playlists FOR UPDATE TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY "cloud_playlists_delete_own"
  ON public.cloud_playlists FOR DELETE TO authenticated
  USING (owner_id = auth.uid());

CREATE OR REPLACE FUNCTION public.guard_cloud_playlists()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE pl_cnt int;
BEGIN
  SELECT count(*) INTO pl_cnt
  FROM public.cloud_playlists
  WHERE owner_id = NEW.owner_id;
  IF pl_cnt >= 150 THEN
    RAISE EXCEPTION 'Playlist limit reached (150)';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_cloud_playlists ON public.cloud_playlists;
CREATE TRIGGER trg_guard_cloud_playlists
  BEFORE INSERT ON public.cloud_playlists
  FOR EACH ROW EXECUTE FUNCTION public.guard_cloud_playlists();

-- ============================================================================
-- 4. PLAYLIST_SHARES: friends-only + pending-only INSERT + recipient-only UPDATE
-- ============================================================================
ALTER TABLE public.playlist_shares ENABLE ROW LEVEL SECURITY;
SELECT pg_temp.drop_all_policies('public', 'playlist_shares');

CREATE POLICY "playlist_shares_select"
  ON public.playlist_shares FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR friend_id = auth.uid());

CREATE POLICY "playlist_shares_insert_friends_pending"
  ON public.playlist_shares FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = auth.uid()
    AND friend_id <> auth.uid()
    AND status = 'pending'
    AND EXISTS (
      SELECT 1 FROM public.cloud_playlists cp
      WHERE cp.id = playlist_id AND cp.owner_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.friendships f
      WHERE f.status = 'accepted'
        AND (
          (f.requester_id = auth.uid() AND f.addressee_id = friend_id)
          OR (f.addressee_id = auth.uid() AND f.requester_id = friend_id)
        )
    )
  );

CREATE POLICY "playlist_shares_update_recipient_only"
  ON public.playlist_shares FOR UPDATE TO authenticated
  USING (friend_id = auth.uid())
  WITH CHECK (
    friend_id = auth.uid()
    AND status IN ('accepted', 'declined')
  );

CREATE POLICY "playlist_shares_delete_participant"
  ON public.playlist_shares FOR DELETE TO authenticated
  USING (owner_id = auth.uid() OR friend_id = auth.uid());

CREATE OR REPLACE FUNCTION public.guard_playlist_shares()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE pending_cnt int;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT count(*) INTO pending_cnt
    FROM public.playlist_shares
    WHERE owner_id = NEW.owner_id AND status = 'pending';
    IF pending_cnt >= 20 THEN
      RAISE EXCEPTION 'Too many pending playlist shares';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.owner_id <> OLD.owner_id OR NEW.friend_id <> OLD.friend_id OR NEW.playlist_id <> OLD.playlist_id THEN
      RAISE EXCEPTION 'Cannot modify share ownership or playlist';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_playlist_shares ON public.playlist_shares;
CREATE TRIGGER trg_guard_playlist_shares
  BEFORE INSERT OR UPDATE ON public.playlist_shares
  FOR EACH ROW EXECUTE FUNCTION public.guard_playlist_shares();

-- ============================================================================
-- 5. LISTENING_ROOMS & ROOM_REQUESTS: host-only room control + pending-only invites
-- ============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='listening_rooms') THEN
    ALTER TABLE public.listening_rooms ENABLE ROW LEVEL SECURITY;
    PERFORM pg_temp.drop_all_policies('public', 'listening_rooms');

    CREATE POLICY "listening_rooms_select"
      ON public.listening_rooms FOR SELECT TO authenticated
      USING (true);

    CREATE POLICY "listening_rooms_insert_host"
      ON public.listening_rooms FOR INSERT TO authenticated
      WITH CHECK (host_id = auth.uid());

    CREATE POLICY "listening_rooms_update_host"
      ON public.listening_rooms FOR UPDATE TO authenticated
      USING (host_id = auth.uid())
      WITH CHECK (host_id = auth.uid());

    CREATE POLICY "listening_rooms_delete_host"
      ON public.listening_rooms FOR DELETE TO authenticated
      USING (host_id = auth.uid());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='room_requests') THEN
    ALTER TABLE public.room_requests ENABLE ROW LEVEL SECURITY;
    PERFORM pg_temp.drop_all_policies('public', 'room_requests');

    CREATE POLICY "room_requests_select"
      ON public.room_requests FOR SELECT TO authenticated
      USING (from_user_id = auth.uid() OR to_user_id = auth.uid());

    CREATE POLICY "room_requests_insert_pending"
      ON public.room_requests FOR INSERT TO authenticated
      WITH CHECK (
        from_user_id = auth.uid()
        AND to_user_id <> auth.uid()
        AND status = 'pending'
        AND (
          kind <> 'invite'
          OR EXISTS (
            SELECT 1 FROM public.friendships f
            WHERE f.status = 'accepted'
              AND (
                (f.requester_id = auth.uid() AND f.addressee_id = to_user_id)
                OR (f.addressee_id = auth.uid() AND f.requester_id = to_user_id)
              )
          )
        )
      );

    CREATE POLICY "room_requests_update_recipient"
      ON public.room_requests FOR UPDATE TO authenticated
      USING (to_user_id = auth.uid())
      WITH CHECK (to_user_id = auth.uid() AND status IN ('accepted', 'declined'));

    CREATE POLICY "room_requests_delete_participant"
      ON public.room_requests FOR DELETE TO authenticated
      USING (from_user_id = auth.uid() OR to_user_id = auth.uid());
  END IF;
END $$;

-- ============================================================================
-- 6. USER_STATS & APP_RELEASES
-- ============================================================================
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='user_stats') THEN
    ALTER TABLE public.user_stats ENABLE ROW LEVEL SECURITY;
    PERFORM pg_temp.drop_all_policies('public', 'user_stats');

    CREATE POLICY "user_stats_select_auth"
      ON public.user_stats FOR SELECT TO authenticated
      USING (true);

    CREATE POLICY "user_stats_write_own"
      ON public.user_stats FOR INSERT TO authenticated
      WITH CHECK (user_id = auth.uid());

    CREATE POLICY "user_stats_update_own"
      ON public.user_stats FOR UPDATE TO authenticated
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());

    CREATE POLICY "user_stats_delete_own"
      ON public.user_stats FOR DELETE TO authenticated
      USING (user_id = auth.uid());
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='app_releases') THEN
    ALTER TABLE public.app_releases ENABLE ROW LEVEL SECURITY;
    PERFORM pg_temp.drop_all_policies('public', 'app_releases');

    CREATE POLICY "app_releases_public_read"
      ON public.app_releases FOR SELECT TO public
      USING (true);
  END IF;
END $$;

-- ============================================================================
-- 7. STORAGE: 'avatars' (strict owner folder) & 'updates' (read-only)
-- ============================================================================
DO $$
DECLARE pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND (
        coalesce(qual, '') ILIKE '%avatars%'
        OR coalesce(with_check, '') ILIKE '%avatars%'
        OR coalesce(qual, '') ILIKE '%updates%'
        OR coalesce(with_check, '') ILIKE '%updates%'
        OR policyname ILIKE '%avatar%'
        OR policyname ILIKE '%update%'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY "avatars_public_read"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'avatars');

CREATE POLICY "avatars_owner_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp', 'gif')
  );

CREATE POLICY "avatars_owner_update"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp', 'gif')
  );

CREATE POLICY "avatars_owner_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "updates_public_read"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'updates');

-- ============================================================================
-- 8. SERVER-SIDE INPUT & ANTI-ABUSE GUARDS (v1.5.40 HARDENING)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.guard_profile_fields()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.display_name IS NOT NULL AND length(NEW.display_name) > 64 THEN
    RAISE EXCEPTION 'Display name too long (max 64)';
  END IF;
  IF NEW.bio IS NOT NULL AND length(NEW.bio) > 500 THEN
    RAISE EXCEPTION 'Bio too long (max 500)';
  END IF;
  IF NEW.avatar_url IS NOT NULL AND length(NEW.avatar_url) > 0 AND NEW.avatar_url !~ '^https?://' THEN
    RAISE EXCEPTION 'Invalid avatar_url protocol';
  END IF;
  IF NEW.banner_url IS NOT NULL AND length(NEW.banner_url) > 0 AND NEW.banner_url !~ '^https?://' THEN
    RAISE EXCEPTION 'Invalid banner_url protocol';
  END IF;
  IF NEW.background_url IS NOT NULL AND length(NEW.background_url) > 0 AND NEW.background_url !~ '^https?://' THEN
    RAISE EXCEPTION 'Invalid background_url protocol';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_fields ON public.profiles;
CREATE TRIGGER trg_guard_profile_fields
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_fields();

CREATE OR REPLACE FUNCTION public.guard_room_requests()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE pending_cnt int;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT count(*) INTO pending_cnt
    FROM public.room_requests
    WHERE from_user_id = NEW.from_user_id AND status = 'pending';
    IF pending_cnt >= 15 THEN
      RAISE EXCEPTION 'Too many pending room requests';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.from_user_id <> OLD.from_user_id
       OR NEW.to_user_id <> OLD.to_user_id
       OR NEW.room_id <> OLD.room_id
       OR NEW.kind <> OLD.kind THEN
      RAISE EXCEPTION 'Cannot mutate room request participants or room';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='room_requests') THEN
    DROP TRIGGER IF EXISTS trg_guard_room_requests ON public.room_requests;
    CREATE TRIGGER trg_guard_room_requests
      BEFORE INSERT OR UPDATE ON public.room_requests
      FOR EACH ROW EXECUTE FUNCTION public.guard_room_requests();
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.guard_payload_sizes()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'user_stats' THEN
    IF octet_length(coalesce(NEW.tracks_json::text, '')) > 600000
       OR octet_length(coalesce(NEW.likes_json::text, '')) > 600000
       OR octet_length(coalesce(NEW.history_json::text, '')) > 400000
       OR octet_length(coalesce(NEW.dislikes_json::text, '')) > 150000
       OR octet_length(coalesce(NEW.search_history_json::text, '')) > 32000 THEN
      RAISE EXCEPTION 'user_stats payload exceeds maximum allowed size';
    END IF;
  ELSIF TG_TABLE_NAME = 'cloud_playlists' THEN
    IF length(coalesce(NEW.name, '')) > 120 OR length(coalesce(NEW.description, '')) > 600 THEN
      RAISE EXCEPTION 'Playlist metadata too long';
    END IF;
    IF octet_length(coalesce(NEW.tracks_json::text, '')) > 800000 THEN
      RAISE EXCEPTION 'Playlist tracks payload exceeds maximum allowed size';
    END IF;
  ELSIF TG_TABLE_NAME = 'listening_rooms' THEN
    IF length(coalesce(NEW.title, '')) > 80 OR length(coalesce(NEW.host_name, '')) > 64 THEN
      RAISE EXCEPTION 'Room title or host name too long';
    END IF;
    IF octet_length(coalesce(NEW.track_json::text, '')) > 64000 THEN
      RAISE EXCEPTION 'Room track payload too large';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='user_stats') THEN
    DROP TRIGGER IF EXISTS trg_guard_user_stats_size ON public.user_stats;
    CREATE TRIGGER trg_guard_user_stats_size
      BEFORE INSERT OR UPDATE ON public.user_stats
      FOR EACH ROW EXECUTE FUNCTION public.guard_payload_sizes();
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='cloud_playlists') THEN
    DROP TRIGGER IF EXISTS trg_guard_cloud_playlists_size ON public.cloud_playlists;
    CREATE TRIGGER trg_guard_cloud_playlists_size
      BEFORE INSERT OR UPDATE ON public.cloud_playlists
      FOR EACH ROW EXECUTE FUNCTION public.guard_payload_sizes();
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='listening_rooms') THEN
    DROP TRIGGER IF EXISTS trg_guard_listening_rooms_size ON public.listening_rooms;
    CREATE TRIGGER trg_guard_listening_rooms_size
      BEFORE INSERT OR UPDATE ON public.listening_rooms
      FOR EACH ROW EXECUTE FUNCTION public.guard_payload_sizes();
  END IF;
END $$;
