import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.55.0';
import { getCallerId } from '../_shared/auth.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface LocationUpdate {
  rider_profile_id: string;
  lat: number;
  lng: number;
  accuracy?: number;
  heading?: number;
  speed?: number;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const callerId = await getCallerId(req);
    if (!callerId) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const { 
      rider_profile_id, 
      lat, 
      lng, 
      accuracy, 
      heading, 
      speed 
    }: LocationUpdate = await req.json();

    if (typeof lat !== 'number' || typeof lng !== 'number' || !isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return new Response(JSON.stringify({ error: 'Invalid coordinates' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    // Riders may only update their own location
    const { data: own } = await supabase.from('profiles').select('id').eq('id', rider_profile_id).eq('user_id', callerId).maybeSingle();
    if (!own) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Update profiles table - CRITICAL FOR RIDER APP
    const { error: profileError } = await supabase
      .from('profiles')
      .update({
        last_known_lat: lat,
        last_known_lng: lng,
        location_updated_at: new Date().toISOString()
      })
      .eq('id', rider_profile_id);

    if (profileError) {
      console.error('Error updating profile location:', profileError);
      throw profileError;
    }

    // Try to upsert rider_locations - if FK fails, skip it (don't crash rider app)
    try {
      const { error: locationError } = await supabase
        .from('rider_locations')
        .upsert({
          rider_id: rider_profile_id,
          latitude: lat,
          longitude: lng,
          accuracy,
          heading,
          speed,
          updated_at: new Date().toISOString()
        }, {
          onConflict: 'rider_id'
        });

      if (locationError) {
        // Log FK errors but don't throw - rider app should still work
        console.warn('rider_locations upsert failed (non-critical):', locationError);
      }
    } catch (err) {
      // Catch any exception during rider_locations update
      console.warn('rider_locations update exception (non-critical):', err);
    }

    console.log('Location updated successfully');

    return new Response(
      JSON.stringify({ 
        success: true, 
        message: 'Location updated',
        timestamp: new Date().toISOString()
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error in update-rider-location-live:', error);
    return new Response(
      JSON.stringify({ error: 'Failed to update location' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
