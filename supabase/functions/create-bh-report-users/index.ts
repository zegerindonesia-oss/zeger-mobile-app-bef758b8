import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.55.0'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface CreateUserRequest {
  email: string;
  password: string;
  riderId: string;
  fullName: string;
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    );

    // Only HO admins/owners may create report accounts
    const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
    const { data: { user: caller } } = await supabaseAdmin.auth.getUser(token);
    if (!caller) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    const { data: callerProfile } = await supabaseAdmin.from('profiles').select('role').eq('user_id', caller.id).maybeSingle();
    if (!callerProfile || !['ho_admin', '1_HO_Admin', '1_HO_Owner', 'ho_owner'].includes(callerProfile.role)) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const { email, password, riderId, fullName }: CreateUserRequest = await req.json();
    if (typeof email !== 'string' || typeof password !== 'string' || password.length < 8 || typeof riderId !== 'string' || typeof fullName !== 'string') {
      return new Response(JSON.stringify({ error: 'Invalid input' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    const { data: rider } = await supabaseAdmin.from('profiles').select('id').eq('id', riderId).maybeSingle();
    if (!rider) {
      return new Response(JSON.stringify({ error: 'Rider not found' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Create auth user
    const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName
      }
    });

    if (authError) {
      console.error('Auth error:', authError);
      return new Response(
        JSON.stringify({ error: authError.message }), 
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    console.log('Auth user created:', authUser.user?.id);

    // Create profile
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .insert({
        user_id: authUser.user!.id,
        full_name: fullName,
        role: 'bh_report',
        is_active: true,
        app_access_type: 'web_backoffice'
      });

    if (profileError) {
      console.error('Profile error:', profileError);
      return new Response(
        JSON.stringify({ error: profileError.message }), 
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    console.log('Profile created');

    // Get profile ID
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('user_id', authUser.user!.id)
      .single();

    if (!profile) {
      return new Response(
        JSON.stringify({ error: 'Failed to get profile ID' }), 
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    // Create branch hub report assignment
    const { error: assignmentError } = await supabaseAdmin
      .from('branch_hub_report_assignments')
      .insert({
        user_id: profile.id,
        rider_id: riderId,
        created_by: caller.id
      });

    if (assignmentError) {
      console.error('Assignment error:', assignmentError);
      return new Response(
        JSON.stringify({ error: assignmentError.message }), 
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      );
    }

    console.log('Assignment created');

    return new Response(
      JSON.stringify({ 
        success: true, 
        user_id: authUser.user!.id,
        profile_id: profile.id,
        message: 'BH Report user created successfully' 
      }),
      { 
        status: 200, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );

  } catch (error: any) {
    console.error('Function error:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    );
  }
});