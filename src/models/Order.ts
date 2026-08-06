import mongoose, { Schema, Document, Model, Types } from "mongoose";
import { tenantModel } from "@/lib/mongodb-tenant";

export interface IOrderItem {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface IOrder extends Document {
  orderNumber: string;
  customer: Types.ObjectId;
  quote?: Types.ObjectId;
  items: IOrderItem[];
  totalValue: number;
  totalAmount: number;
  status: string;
  dispatchStatus: string;
  department: string;
  assignedTo?: Types.ObjectId;
  orderDate?: Date;
  deliveryDate?: Date;
  notes: string;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;

  orgId?: mongoose.Types.ObjectId;
}

const OrderItemSchema = new Schema<IOrderItem>({
  description: { type: String, required: true },
  quantity: { type: Number, required: true, min: 1 },
  unitPrice: { type: Number, required: true, min: 0 },
  total: { type: Number, required: true },
});

const OrderSchema = new Schema<IOrder>({
    orgId: { type: Schema.Types.ObjectId, ref: "Organization", index: true },

    orderNumber: { type: String, required: true, unique: true },
    customer: { type: Schema.Types.ObjectId, ref: "Customer", required: true },
    quote: { type: Schema.Types.ObjectId, ref: "Quote" },
    items: [OrderItemSchema],
    totalValue: { type: Number, default: 0 },
    totalAmount: { type: Number, default: 0 },
    status: {
      type: String,
      default: "Draft",
    },
    dispatchStatus: {
      type: String,
      enum: ["Not Dispatched", "Pending Dispatch", "Dispatched", "Delivered", "Returned", "Not Applicable", "Not Applicable (e.g., Digital Product)"],
      default: "Not Dispatched",
    },
    department: { type: String, default: "" },
    assignedTo: { type: Schema.Types.ObjectId, ref: "User" },
    orderDate: { type: Date, default: Date.now },
    deliveryDate: { type: Date },
    notes: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  }, { timestamps: true }
);

OrderSchema.index({ orderNumber: 1 });
OrderSchema.index({ status: 1, createdAt: -1 });

const Order: Model<IOrder> = tenantModel<IOrder>("Order", OrderSchema);

export default Order;
