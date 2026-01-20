

export enum UserRole {
  PASSENGER = 'PASSENGER',
  DRIVER = 'DRIVER',
  ADMIN = 'ADMIN'
}

export enum RideStatus {
  SEARCHING = 'SEARCHING',
  OFFER_RECEIVED = 'OFFER_RECEIVED',
  ACCEPTED = 'ACCEPTED',
  ARRIVED = 'ARRIVED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
  SCHEDULED = 'SCHEDULED', // New Status
  IDLE = 'IDLE'
}

export enum PaymentMethod {
  CASH = 'CASH',
  WALLET = 'WALLET',
  CARD = 'CARD',
  INSTAPAY = 'INSTAPAY'
}

export enum VehicleType {
  STANDARD = 'STANDARD',
  COMFORT = 'COMFORT',
  MOTO = 'MOTO'
}

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface Place {
  id: string;
  name: string;
  address: string;
  coords: Coordinates;
  type: 'history' | 'place' | 'home' | 'work';
  isGooglePlace?: boolean;
}

export interface Review {
  id?: string;
  reviewerId: string;
  reviewerName: string;
  rating: number;
  comment?: string;
  rideId: string;
  timestamp: any;
}

export interface SavedCard {
  id: string;
  brand: 'visa' | 'mastercard';
  last4: string;
  expiry: string;
}

export interface SafetyContact {
  id: string;
  name: string;
  phone: string;
}

// "users" collection
export interface User {
  id: string;
  name: string;
  phone: string;
  email?: string; 
  role: UserRole;
  avatar?: string;
  rating?: number;
  totalRatings?: number;
  walletBalance?: number;
  fcmToken?: string;
  profileCompleted?: boolean;
  
  // Security
  deviceFingerprint?: string;
  isBanned?: boolean;
  banReason?: string;

  hasPasskey?: boolean;
  passcode?: string;
  driverStatus?: 'none' | 'pending' | 'approved' | 'rejected'; 
  defaultPaymentMethod?: PaymentMethod;
  savedCards?: SavedCard[];
  defaultCardId?: string;
  favoriteDrivers?: string[];
  safetyContacts?: SafetyContact[]; // New for SOS
  
  createdAt?: any;
}

// Combined interface for UI
export interface Driver extends User {
  // Personal Verification
  nationalId?: string;
  nationalIdUrl?: string;
  nationalIdBackUrl?: string;
  
  // Vehicle Details
  vehicleBrand: string; 
  vehicleType: string; 
  vehicleModel: string; 
  vehicleYear: string;  
  vehiclePlate: string;
  vehicleColor: string;
  vehicleImageUrl: string;
  licenseNumber: string;
  licenseUrl?: string; 
  vehicleRegFrontUrl?: string;
  vehicleRegBackUrl?: string;
  
  // Stats
  earnings: number;
  totalRides: number;
  
  // Runtime
  isOnline?: boolean;
  currentLocation?: Coordinates;
  searchRadius?: number; // New: Driver's preferred search radius in KM
  
  // InstaPay Integration
  instapayHandle?: string;
  
  // Approval Status
  status?: 'pending' | 'approved' | 'rejected';

  // Subscription Model
  subscriptionStatus?: 'active' | 'expired';
  subscriptionPlan?: 'weekly' | 'monthly';
  subscriptionExpiry?: number; // Timestamp

  // New verification fields
  criminalRecordUrl?: string;
  isVerified?: boolean;
}

export interface OfferDetails {
  id?: string;
  driverId: string;
  driverName: string;
  driverAvatar?: string;
  driverRating?: number;
  driverLocation?: Coordinates; // New: Driver's location at time of offer
  price: number;
  vehicleModel?: string;
  vehiclePlate?: string;
  isVerified?: boolean; // New: to show on offer card
  status?: 'pending' | 'accepted' | 'rejected';
}

export interface Ride {
  id: string;
  passengerId: string;
  passengerName?: string;
  passengerToken?: string;
  driverId?: string | null;
  driverLocation?: Coordinates;
  driverHeading?: number;
  pickup: {
    address: string;
    coords: Coordinates;
  };
  dropoff: {
    address: string;
    coords: Coordinates;
  };
  status: RideStatus;
  fare: number;
  commission?: number;
  driverNet?: number;
  distanceValue: number;
  distanceText: string;
  durationText: string;
  timestamp: number;
  scheduledTime?: number; // New field for scheduled rides
  createdAt: any;
  paymentMethod: PaymentMethod;
  requestedVehicleType: VehicleType;
  rating?: number;
  review?: string;
  currentOffer?: OfferDetails;
  preferredDriverIds?: string[];
  cancelledBy?: string;
  cancelReason?: string;
  acceptedAt?: number;
  cancellationRequest?: {
    requestedAt: number;
    status: 'pending' | 'rejected';
  };
  searchRadiusKm?: number; // New: Current search radius for this ride
  notifiedDriverIds?: string[]; // New: Tracks drivers who have been notified
  rejectedBy?: string[]; // New: Tracks drivers who have rejected/dismissed a ride

  // --- NEW: Parcel Delivery & SOS ---
  rideType?: 'RIDE' | 'PARCEL';
  parcelDetails?: string;
  recipient?: {
    name: string;
    phone: string;
  };
  deliveryProof?: {
    signatureUrl?: string;
    photoUrl?: string;
    confirmedAt?: any;
  };
  sosEvent?: {
    triggeredBy: string; // 'passenger' or 'driver'
    location: Coordinates;
    timestamp: any;
  };
}

export interface ChatMessage {
  id: string;
  senderId: string;
  text: string;
  timestamp: any; 
  isSystem?: boolean; // New field for system messages
}

// --- SUPPORT FEATURE ---
export interface SupportTicket {
  id: string;
  userId: string;
  subject: string;
  status: 'open' | 'closed';
  createdAt: any;
  lastMessageAt: any;
  rideId?: string; 
}

export interface SupportMessage {
  id: string;
  text: string;
  senderId: string; 
  timestamp: any;
  isAdmin?: boolean;
}

export interface PricingConfig {
  city: string;
  minPricePerKm: number;
  recommendedPricePerKm: number;
  maxPricePerKm: number;
  minimumFare: number;
  waitingPricePerMinute: number;
  freeWaitingMinutes: number;
  nightSurchargeEnabled: boolean;
  nightSurchargeValue: number;
  nightSurchargeStartHour: number; // e.g. 0 for 12 AM
  nightSurchargeEndHour: number;   // e.g. 6 for 6 AM
  lastUpdatedAt: any;
  subscriptionWeeklyFee: number;
  subscriptionMonthlyFee: number;
}

// --- GLOBAL APP SETTINGS ---
export interface AppSettings {
  promoBanner: {
    isEnabled: boolean;
    textEn: string;
    textAr: string;
    backgroundColor?: string;
    textColor?: string;
  };
}
