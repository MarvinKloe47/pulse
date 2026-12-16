// Copy to config.local.js (ignored by Git) to opt into the prepared cloud mode.
// Only these public configuration fields are accepted. Never add passwords,
// service-role keys, database credentials or access/refresh tokens.
export const options = {
 mode:'supabase',
 config:{url:'https://enqennbghqoorlkcodvb.supabase.co',publishableKey:'sb_publishable_REPLACE'}
};
