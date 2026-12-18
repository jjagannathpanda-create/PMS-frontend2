export type UserRole = "admin" | "pharmacist";

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface StockBatch {
  id: number;
  store_id: number;
  store_code?: string | null;
  store_name?: string | null;
  item_id: number;
  batch_number: string;
  expiry_date: string;
  quantity: number;
  purchase_price: string;
  updated_at: string;
}

export interface ItemSummary {
  id: number;
  sku: string;
  name: string;
  generic_name: string | null;
  category: string | null;
  manufacturer: string | null;
  unit: string;
  mrp: string;
  sale_price: string;
  tax_percent: string;
  reorder_level: number;
  total_stock: number;
  earliest_expiry: string | null;
  is_low_stock: boolean;
  created_at: string;
  updated_at: string;
}

export interface ItemDetail extends ItemSummary {
  batches: StockBatch[];
}

export type ImportType =
  | "item_master"
  | "stock_update"
  | "purchase_requisition"
  | "purchase_order"
  | "grn";

export interface ImportRowError {
  row: number;
  sku: string | null;
  error: string;
}

export interface ExcelImportSummary {
  import_log_id: number;
  filename: string;
  import_type: ImportType;
  total_rows: number;
  inserted: number;
  updated: number;
  failed_rows: number;
  errors: ImportRowError[];
}

export interface LowStockAlert {
  item_id: number;
  sku: string;
  name: string;
  unit: string;
  reorder_level: number;
  total_stock: number;
}

export interface BatchExpiryAlert {
  batch_id: number;
  item_id: number;
  sku: string;
  item_name: string;
  batch_number: string;
  expiry_date: string;
  quantity: number;
}

export interface StockAlertsResponse {
  low_stock_items: LowStockAlert[];
  expiring_soon_batches: BatchExpiryAlert[];
  expired_batches: BatchExpiryAlert[];
}

export interface ImportLog {
  id: number;
  uploaded_by: number;
  uploaded_by_name: string;
  import_type: ImportType;
  filename: string;
  total_rows: number;
  success_rows: number;
  failed_rows: number;
  errors_json: ImportRowError[];
  created_at: string;
}

export type PaymentMethod = "cash" | "upi" | "card";

export interface InvoiceLineRequest {
  item_id: number;
  quantity: number;
}

export interface InvoiceCreateRequest {
  customer_name: string;
  customer_phone?: string | null;
  discount: number;
  payment_method: PaymentMethod;
  items: InvoiceLineRequest[];
}

export interface SalesRefundItem {
  id: number;
  invoice_item_id: number;
  item_id: number;
  sku: string;
  item_name: string;
  unit: string;
  batch_id: number;
  batch_number: string;
  expiry_date: string;
  quantity: number;
  restocked: boolean;
  unit_price: string;
  tax_amount: string;
  line_total: string;
}

export interface SalesRefund {
  id: number;
  refund_number: string;
  invoice_id: number;
  invoice_number: string;
  customer_name: string;
  processed_by: number;
  processed_by_name: string;
  payment_method: PaymentMethod;
  refund_subtotal: string;
  refund_tax_total: string;
  refund_total: string;
  reason: string;
  created_at: string;
  items: SalesRefundItem[];
}

export interface SalesRefundLineRequest {
  invoice_item_id: number;
  quantity: number;
  restock: boolean;
}

export interface SalesRefundCreateRequest {
  payment_method: PaymentMethod;
  reason: string;
  items: SalesRefundLineRequest[];
}

export interface InvoiceItem {
  id: number;
  item_id: number;
  sku: string;
  item_name: string;
  unit: string;
  batch_id: number;
  batch_number: string;
  expiry_date: string;
  quantity: number;
  refunded_quantity: number;
  remaining_quantity: number;
  unit_price: string;
  tax_amount: string;
  line_total: string;
}

export interface InvoiceSummary {
  id: number;
  invoice_number: string;
  customer_name: string;
  customer_phone: string | null;
  pharmacist_id: number;
  pharmacist_name: string;
  subtotal: string;
  tax_total: string;
  discount: string;
  grand_total: string;
  refunded_total: string;
  net_total: string;
  payment_method: PaymentMethod;
  created_at: string;
}

export interface InvoiceDetail extends InvoiceSummary {
  items: InvoiceItem[];
  refunds: SalesRefund[];
}

export interface DashboardMetrics {
  today_sales_total: string;
  today_refunds_total: string;
  today_net_sales_total: string;
  today_invoice_count: number;
  total_items: number;
  total_stock_units: number;
  pharmacy_stock_units: number;
  warehouse_stock_units: number;
  requested_transfers_count: number;
  in_transit_transfers_count: number;
  low_stock_count: number;
  expiring_soon_count: number;
  expired_batch_count: number;
  recent_invoices: InvoiceSummary[];
}

export type StockEventType =
  | "stock_in"
  | "sale"
  | "adjustment"
  | "expired_disposal"
  | "refund_restock"
  | "transfer_out"
  | "transfer_in";

export interface StockEvent {
  id: number;
  store_id?: number | null;
  store_code?: string | null;
  store_name?: string | null;
  item_id: number;
  sku: string;
  item_name: string;
  unit: string;
  batch_id: number;
  batch_number: string;
  performed_by: number;
  performed_by_name: string;
  event_type: StockEventType;
  quantity_delta: number;
  quantity_before: number;
  quantity_after: number;
  reference: string | null;
  notes: string | null;
  created_at: string;
}

export interface Vendor {
  id: number;
  code: string;
  name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  address: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type RequisitionStatus = "pending" | "approved" | "rejected" | "converted";

export interface PRItem {
  id: number;
  item_id: number;
  sku: string;
  item_name: string;
  unit: string;
  requested_qty: number;
  notes: string | null;
}

export interface PurchaseRequisition {
  id: number;
  pr_number: string;
  requested_by: number;
  requested_by_name: string;
  approved_by: number | null;
  approved_by_name: string | null;
  status: RequisitionStatus;
  needed_by: string | null;
  notes: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
  items: PRItem[];
}

export type PurchaseOrderStatus =
  | "draft"
  | "sent"
  | "partially_received"
  | "completed"
  | "short_closed"
  | "cancelled";

export interface POItem {
  id: number;
  item_id: number;
  sku: string;
  item_name: string;
  unit: string;
  ordered_qty: number;
  received_qty: number;
  pending_qty: number;
  expected_unit_cost: string;
  line_total: string;
}

export interface VendorLastPrice {
  unit_cost: string;
  source: "grn" | "po";
  reference: string;
  recorded_date: string;
}

export interface PurchaseOrder {
  id: number;
  po_number: string;
  vendor_id: number;
  vendor_code: string;
  vendor_name: string;
  requisition_id: number | null;
  pr_number: string | null;
  created_by: number;
  created_by_name: string;
  status: PurchaseOrderStatus;
  expected_date: string | null;
  notes: string | null;
  total_amount: string;
  created_at: string;
  updated_at: string;
  items: POItem[];
}

export interface GRNItem {
  id: number;
  po_item_id: number | null;
  item_id: number;
  sku: string;
  item_name: string;
  unit: string;
  batch_id: number;
  batch_number: string;
  expiry_date: string;
  ordered_qty: number | null;
  received_qty: number;
  shortage_qty: number;
  unit_cost: string;
  line_total: string;
}

export interface GoodsReceipt {
  id: number;
  grn_number: string;
  store_id: number;
  store_code: string;
  store_name: string;
  vendor_id: number;
  vendor_code: string;
  vendor_name: string;
  purchase_order_id: number | null;
  po_number: string | null;
  vendor_challan_no: string;
  received_by: number;
  received_by_name: string;
  received_date: string;
  notes: string | null;
  total_received_qty: number;
  total_shortage_qty: number;
  has_shortage: boolean;
  created_at: string;
  updated_at: string;
  items: GRNItem[];
}

export type StoreType = "pharmacy" | "warehouse";

export interface StoreInfo {
  id: number;
  code: string;
  name: string;
  store_type: StoreType;
  is_sellable: boolean;
  is_active: boolean;
  address: string | null;
  total_units: number;
  sku_count: number;
  batch_count: number;
  created_at: string;
  updated_at: string;
}

export interface WarehouseBatch {
  id: number;
  store_id: number;
  store_code: string;
  store_name: string;
  item_id: number;
  sku: string;
  item_name: string;
  generic_name: string | null;
  unit: string;
  batch_number: string;
  expiry_date: string;
  quantity: number;
  purchase_price: string;
  updated_at: string;
}

export type TransferStatus = "requested" | "in_transit" | "arrived" | "cancelled";

export interface TransferItem {
  id: number;
  item_id: number;
  sku: string;
  item_name: string;
  unit: string;
  source_batch_id: number | null;
  batch_number: string | null;
  expiry_date: string | null;
  unit_cost: string;
  requested_qty: number;
  dispatched_qty: number;
  received_qty: number;
  shortage_qty: number;
  notes: string | null;
}

export interface StockTransfer {
  id: number;
  transfer_number: string;
  from_store_id: number;
  from_store_code: string;
  from_store_name: string;
  to_store_id: number;
  to_store_code: string;
  to_store_name: string;
  status: TransferStatus;
  requested_by: number;
  requested_by_name: string;
  dispatched_by: number | null;
  dispatched_by_name: string | null;
  received_by: number | null;
  received_by_name: string | null;
  requested_at: string;
  dispatched_at: string | null;
  arrived_at: string | null;
  notes: string | null;
  total_requested_qty: number;
  total_dispatched_qty: number;
  total_received_qty: number;
  created_at: string;
  updated_at: string;
  items: TransferItem[];
}
