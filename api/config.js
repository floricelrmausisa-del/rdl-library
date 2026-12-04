// Hands the browser the public Supabase settings from Vercel environment variables.
// The anon key is safe to expose: row-level security in supabase/schema.sql protects the data.
module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
  });
};
