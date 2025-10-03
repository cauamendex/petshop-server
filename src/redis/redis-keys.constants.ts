/**
 * Redis Keys Constants
 * Organize all Redis keys in one place for better maintainability
 */

export const REDIS_KEYS = {
  // User sessions and authentication
  USER_SESSION: (userId: string) => `user:${userId}:session`,
  BUSINESS_SESSION: (businessId: string) => `business:${businessId}:session`,
  STAFF_SESSION: (staffId: string) => `staff:${staffId}:session`,
  
  // Rate limiting
  RATE_LIMIT: (ip: string, endpoint: string) => `rate:${ip}:${endpoint}`,
  
  // Cache for frequently accessed data
  BUSINESS_PROFILE: (businessId: string) => `cache:business:${businessId}`,
  USER_PROFILE: (userId: string) => `cache:user:${userId}`,
  SERVICES_BY_BUSINESS: (businessId: string) => `cache:services:business:${businessId}`,
  APPOINTMENTS_BY_BUSINESS: (businessId: string, date: string) => `cache:appointments:${businessId}:${date}`,
  
  // Temporary data storage
  TEMP_TOKEN: (token: string) => `temp:token:${token}`,
  EMAIL_VERIFICATION: (email: string) => `temp:email:${email}`,
  PASSWORD_RESET: (token: string) => `temp:reset:${token}`,
  
  // Real-time features
  NOTIFICATIONS: (userId: string) => `notifications:${userId}`,
  ONLINE_USERS: 'online:users',
  
  // Payment and booking holds
  APPOINTMENT_HOLD: (appointmentId: string) => `hold:appointment:${appointmentId}`,
  PAYMENT_PROCESSING: (paymentId: string) => `payment:processing:${paymentId}`,
  
  // Analytics and metrics (temporary storage)
  DAILY_STATS: (businessId: string, date: string) => `stats:daily:${businessId}:${date}`,
  MONTHLY_STATS: (businessId: string, month: string) => `stats:monthly:${businessId}:${month}`,
  
  // Search and filters cache
  SEARCH_RESULTS: (query: string, filters: string) => `search:${query}:${filters}`,
  
  // System-wide settings
  SYSTEM_MAINTENANCE: 'system:maintenance',
  FEATURE_FLAGS: 'system:features',
} as const;

/**
 * Default TTL values (in seconds)
 */
export const REDIS_TTL = {
  SESSION: 60 * 60 * 24 * 7, // 7 days
  LONG_SESSION: 60 * 60 * 24 * 30, // 30 days (remember me)
  CACHE_SHORT: 60 * 5, // 5 minutes
  CACHE_MEDIUM: 60 * 30, // 30 minutes
  CACHE_LONG: 60 * 60 * 2, // 2 hours
  TEMP_TOKEN: 60 * 15, // 15 minutes
  EMAIL_VERIFICATION: 60 * 60 * 24, // 24 hours
  PASSWORD_RESET: 60 * 60, // 1 hour
  APPOINTMENT_HOLD: 60 * 15, // 15 minutes
  PAYMENT_PROCESSING: 60 * 10, // 10 minutes
  RATE_LIMIT: 60 * 60, // 1 hour
  SEARCH_CACHE: 60 * 10, // 10 minutes
  DAILY_STATS: 60 * 60 * 25, // 25 hours (slightly more than a day)
  MONTHLY_STATS: 60 * 60 * 24 * 32, // 32 days (slightly more than a month)
} as const; 