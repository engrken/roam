import { z } from "zod";
export const marketplaceLeadSchema = z.object({
  type:z.literal("HOST"),
  fullName:z.string().trim().min(2).max(100),
  email:z.string().trim().toLowerCase().email().max(254),
  phone:z.string().trim().max(30).optional().or(z.literal("")),
  city:z.string().trim().min(2).max(100),
  providerType:z.enum(["INDIVIDUAL","BUSINESS"]),
  vehicleCategory:z.enum(["MOTORCYCLE","SCOOTER","CAR","SUV","VAN","PICKUP","BUS","TRUCK","OTHER"]),
  consent:z.literal(true),
});
