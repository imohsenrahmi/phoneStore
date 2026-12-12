import { z } from 'zod';
import { isValidIranianMobile } from './domain/rules.js';

const phone = z.string().trim().refine(isValidIranianMobile, 'شماره موبایل باید با ۰۹ و ۱۱ رقم وارد شود.');
const money = z.number().int().min(0).max(2_000_000_000_000);

export const loginSchema = z.object({ email: z.string().trim().email().max(180), password: z.string().min(1).max(200) });
export const customerRegisterSchema = z.object({ name: z.string().trim().min(2).max(120), phone, email: z.string().trim().email().max(180), password: z.string().min(12).max(200) });
export const reviewSchema = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().min(12).max(1200) });
export const reviewModerationSchema = z.object({ status: z.enum(['PUBLISHED', 'HIDDEN']) });
export const customerAccountApprovalSchema = z.object({ approved: z.boolean() });
export const customerSchema = z.object({
  name: z.string().trim().min(2).max(120), phone, email: z.string().trim().email().max(180).optional().or(z.literal('')),
  address: z.string().trim().max(500).optional(), notes: z.string().trim().max(1000).optional(),
});
export const ticketSchema = z.object({
  customerName: z.string().trim().min(2).max(120), customerPhone: phone,
  deviceType: z.enum(['MOBILE', 'TABLET', 'WATCH', 'OTHER']), brand: z.string().trim().min(1).max(80),
  model: z.string().trim().min(1).max(120), imei: z.string().trim().max(32).optional(), serialNumber: z.string().trim().max(80).optional(),
  fault: z.string().trim().min(3).max(500), description: z.string().trim().max(2000).optional(),
  intakeCondition: z.string().trim().max(1000).optional(), accessories: z.string().trim().max(500).optional(),
  deliveryMethod: z.enum(['COUNTER', 'COURIER']), deliveryAddress: z.string().trim().max(500).optional(),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).default('NORMAL'), assignedTo: z.string().uuid().optional().or(z.literal('')),
}).refine((v) => v.deliveryMethod !== 'COURIER' || Boolean(v.deliveryAddress?.trim()), { message: 'نشانی دریافت با پیک الزامی است.', path: ['deliveryAddress'] });
export const ticketUpdateSchema = z.object({ diagnosis: z.string().trim().max(2000).optional(), laborAmount: money.optional(), priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(), estimatedReadyAt: z.string().datetime().optional().nullable(), assignedTo: z.string().uuid().nullable().optional() }).refine((v) => Object.keys(v).length > 0);
export const statusSchema = z.object({ status: z.enum(['RECEIVED', 'DIAGNOSING', 'AWAITING_PARTS', 'IN_REPAIR', 'READY', 'CANCELED']) });
export const partSchema = z.object({ sku: z.string().trim().min(1).max(60), name: z.string().trim().min(2).max(160), category: z.string().trim().max(80).optional(), brandCompatibility: z.string().trim().max(200).optional(), costPrice: money, sellPrice: money, minStock: z.number().int().min(0).max(1_000_000), supplierId: z.string().uuid().nullable().optional() });
export const stockReceiptSchema = z.object({ partId: z.string().uuid(), quantity: z.number().int().min(1).max(1_000_000), unitCost: money, note: z.string().trim().max(500).optional() });
export const ticketPartSchema = z.object({ partId: z.string().uuid(), quantity: z.number().int().min(1).max(1000) });
export const paymentSchema = z.object({ amount: z.number().int().min(1).max(2_000_000_000_000), method: z.enum(['CASH', 'CARD', 'TRANSFER']), reference: z.string().trim().max(120).optional(), note: z.string().trim().max(500).optional() });
export const deliverSchema = z.object({ warrantyMonths: z.number().int().min(0).max(60).optional(), warrantyNotes: z.string().trim().max(500).optional() });
export const supplierSchema = z.object({ name: z.string().trim().min(2).max(160), contactName: z.string().trim().max(120).optional(), phone: z.string().trim().max(32).optional(), email: z.string().trim().email().max(180).optional().or(z.literal('')), address: z.string().trim().max(500).optional(), notes: z.string().trim().max(1000).optional() });
export const userSchema = z.object({ name: z.string().trim().min(2).max(120), email: z.string().trim().email().max(180), password: z.string().min(12).max(200), role: z.enum(['TECHNICIAN', 'CASHIER']) });
export const settingsSchema = z.object({ shopName: z.string().trim().min(2).max(160), phone: z.string().trim().max(32).optional(), address: z.string().trim().max(500).optional(), workingHours: z.string().trim().max(240).optional(), currency: z.enum(['IRR', 'IRT']), locale: z.enum(['fa-IR', 'en-US']), direction: z.enum(['rtl', 'ltr']), taxRate: z.number().min(0).max(100), warrantyMonths: z.number().int().min(0).max(60) });
export const publicTrackSchema = z.object({ ticketNo: z.string().trim().min(6).max(32), phone });
export const publicBookingSchema = z.object({
  name: z.string().trim().min(2).max(120), phone,
  deviceType: z.enum(['MOBILE', 'TABLET', 'WATCH', 'OTHER']), brand: z.string().trim().min(1).max(80), model: z.string().trim().min(1).max(120),
  imei: z.string().trim().max(32).optional(), serialNumber: z.string().trim().max(80).optional(),
  fault: z.string().trim().min(3).max(500), description: z.string().trim().max(2000).optional(),
  deliveryMethod: z.enum(['COUNTER', 'COURIER']), deliveryAddress: z.string().trim().max(500).optional(), consent: z.literal(true),
}).refine((v) => v.deliveryMethod !== 'COURIER' || Boolean(v.deliveryAddress?.trim()), { message: 'نشانی دریافت با پیک الزامی است.', path: ['deliveryAddress'] });

export const organizationRequestSchema = z.object({
  organizationName: z.string().trim().min(2).max(160),
  contactName: z.string().trim().min(2).max(120),
  phone,
  quantityBand: z.enum(['1_5', '6_20', '21_50', 'OVER_50']),
  notes: z.string().trim().max(1500).optional(),
});
export const organizationRequestStatusSchema = z.object({ status: z.enum(['NEW', 'CONTACTED', 'CLOSED']) });
