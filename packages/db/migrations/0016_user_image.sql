-- Better Auth 1.7.7+ checks at startup that every core user field exists in
-- the Drizzle schema, and refuses to run otherwise. 0010 dropped "user".image
-- as unused; it is still unused (no OAuth provider, no avatars) but has to be
-- there. Nullable with no default, so this is a metadata-only change.

ALTER TABLE "user" ADD COLUMN "image" text;
