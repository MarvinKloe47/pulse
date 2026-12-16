// Explicit local test mode. This is not a cloud fallback.
export const options = {mode:'local'};
// Cloud is selected explicitly. Keep the key empty until the project owner
// provides its public publishable key, preferably in ignored config.local.js.
export const supabaseConfig = {
 url:'https://enqennbghqoorlkcodvb.supabase.co',
 publishableKey:''
};
