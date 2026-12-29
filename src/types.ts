export type AccountType = "customer" | "driver";
export type ThemePref = "light" | "dark" | "system";
export type DriverStatus = "pending" | "approved" | "rejected";
export type BookingStatus = "searching" | "assigned" | "arriving" | "arrived" | "picked_up" | "started" | "completed" | "cancelled";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  avatar_url: string;
  address: string;
  language: string;
  account_type: AccountType | null;
  role: "user" | "admin";
  loyalty_points: number;
  settings: { theme: ThemePref; notifications: boolean };
}

export interface DriverDetails {
  id: string;
  licence_number: string;
  licence_expiry: string;
  vehicle_reg_number: string;
  vehicle_category: string;
  vehicle_photo_url: string;
  status: DriverStatus;
  online: boolean;
}

export interface VehicleCategory {
  id: string;
  name: string;
  description: string;
  emoji: string;
  base_fare: number;
  base_km: number;
  per_km: number;
  capacity_kg: number;
  active: boolean;
}

export interface Booking {
  id: string;
  customer_id: string;
  driver_id: string | null;
  category_id: string;
  pickup_address: string;
  pickup_lat: number;
  pickup_lng: number;
  drop_address: string;
  drop_lat: number;
  drop_lng: number;
  distance_meters: number;
  duration_seconds: number;
  estimated_fare: number;
  goods_description: string;
  weight_kg: number;
  item_count: number;
  instructions: string;
  scheduled_for: string;
  customer_phone: string;
  driver_name: string;
  driver_phone: string;
  vehicle_reg: string;
  status: BookingStatus;
  created_at: string;
  accepted_at: string | null;
  updated_at: string;
}

export interface DriverLocation {
  driver_id: string;
  lat: number;
  lng: number;
  heading: number | null;
  active_booking_id: string | null;
  updated_at: string;
}
