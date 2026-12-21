import { createClient } from '@supabase/supabase-js';
import { generateSecurePassword, getSafeErrorMessage } from '@/lib/security';

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://pdcgcqsgzupoyzklvoju.supabase.co';
export const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBkY2djcXNnenVwb3l6a2x2b2p1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk0OTM0MDUsImV4cCI6MjA4NTA2OTQwNX0.Adh2epzvTt0jmif6x6FdJr0YphHtZ_spciyg9z1Et0s';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Edge function URL for sending emails
export const EDGE_FUNCTION_URL = `${supabaseUrl}/functions/v1/send-welcome-email`;

/**
 * Register a new volunteer
 * @param {Object} formData - The volunteer form data
 * @returns {Promise<{success: boolean, ilj_id?: string, error?: string}>}
 */
export async function registerVolunteer(formData) {
    try {
        const generatedPassword = generateSecurePassword(12);

        // Prepare the data for RPC
        const rpcParams = {
            p_first_name: formData.firstName,
            p_middle_name: formData.middleName || null,
            p_last_name: formData.lastName,
            p_dob: `${formData.dob.getFullYear()}-${String(formData.dob.getMonth() + 1).padStart(2, '0')}-${String(formData.dob.getDate()).padStart(2, '0')}`,
            p_age: formData.age || null,
            p_gender: formData.gender,
            p_mobile_number: formData.mobileNumber,
            p_email: formData.email,
            p_address_line1: formData.addressLine1,
            p_address_line2: formData.addressLine2 || null,
            p_district: formData.district,
            p_city: formData.city,
            p_state: formData.state,
            p_country: formData.country,
            p_pincode: formData.pincode,
            p_sangh_name: formData.sanghName || null,
            p_dharmik_studies: formData.dharmikStudies || null,
            p_qualification: formData.qualification,
            p_specialization: formData.specialization,
            p_occupation: formData.occupation,
            p_occupation_other: formData.occupationOther || null,
            p_hobbies: formData.hobbies || null,
            p_skills: formData.skills || null,
            p_referred_by: formData.referredBy || null,
            p_volunteering_preference1: formData.volunteeringPreference1,
            p_volunteering_preference2: formData.volunteeringPreference2 || null,
            p_volunteering_preference3: formData.volunteeringPreference3 || null,
            p_availability_days: formData.availabilityDays,
            p_time_commitment: formData.timeCommitment || null,
            p_participation_mode: formData.participationMode,
            p_additional_areas: formData.additionalAreas || null,
            p_password_hash: generatedPassword,
        };

        const { data, error } = await supabase.rpc('register_volunteer_secure', rpcParams);

        if (error) {
            console.error('Registration RPC error:', getSafeErrorMessage(error));
            return {
                success: false,
                error: getSafeErrorMessage(error, 'Failed to register volunteer')
            };
        }

        if (!data.success) {
            return {
                success: false,
                code: data.code || null,
                error: getSafeErrorMessage(data.error, 'Failed to register volunteer')
            };
        }

        return {
            success: true,
            ilj_id: data.ilj_id,
            message: `Registration successful! Your ILJ ID is ${data.ilj_id}`
        };

    } catch (error) {
        console.error('Registration error:', getSafeErrorMessage(error));
        return {
            success: false,
            error: getSafeErrorMessage(error, 'An unexpected error occurred')
        };
    }
}

/**
 * Duplicate check for volunteer registration.
 * Email is compared case-insensitively; mobile numbers by their last 10 digits.
 * Uses a SECURITY DEFINER RPC that only returns booleans (no volunteer data exposed).
 * @returns {Promise<{ emailExists: boolean, phoneExists: boolean }>}
 */
export async function checkVolunteerDuplicate(email, mobileNumber) {
    const { data, error } = await supabase.rpc('check_volunteer_duplicate', {
        p_email: email || '',
        p_mobile: mobileNumber || '',
    });
    if (error) {
        // Fail open here — register_volunteer_secure enforces the same rule server-side.
        console.error('Duplicate check error:', getSafeErrorMessage(error));
        return { emailExists: false, phoneExists: false };
    }
    return {
        emailExists: !!data?.email_exists,
        phoneExists: !!data?.phone_exists,
    };
}
