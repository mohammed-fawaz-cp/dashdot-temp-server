import { createClient } from '@supabase/supabase-js'

// Create a single supabase client for interacting with your database
const supabase = createClient(
  process.env.SUPABASE_URL, 
  process.env.SUPABASE_ANON_KEY
)


export const getfullData = async()=>{
try {
    let { data, error } = await supabase
      .from('user')
      .select('*')
    if (error) throw error;
    return data
} catch (error) {
    throw error
}
          
}

export const readFcmToken = async(id)=>{
    try{
        // fcm tokens is stored in the user table, filtered by user id
        const { data, error } = await supabase
            .from("user")
            .select("fcmtokens")
            .eq("id", id)
            .single()

        if (error) {
            console.error(`Error fetching FCM token for user ${id}:`, error)
            return null
        }

        console.log(`FCM tokens for user ${id}:`, data?.fcmtokens)
        return data?.fcmtokens
    } catch(error) {
        console.error("Database error in readFcmToken:", error)
        throw error
    }
}