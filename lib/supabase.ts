// The website talks to the SAME Supabase as the mobile app.
// Only the public anon key is used here. Never put the service role key in the website.
import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);