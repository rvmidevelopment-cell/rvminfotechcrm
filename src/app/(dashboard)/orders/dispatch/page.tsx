"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { 
  RefreshCw, 
  Plus, 
  User, 
  Truck, 
  Clock, 
  Package, 
  CheckCircle2, 
  XCircle, 
  Edit, 
  Loader2, 
  Shield, 
  Search, 
  Save, 
  UserPlus 
} from "lucide-react";
import Modal from "@/components/shared/modal";
import { usePermission } from "@/hooks/use-permission";

interface OrderItem {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

interface Order {
  _id: string;
  orderNumber: string;
  customer?: { _id: string; firstName: string; lastName: string; company: string; email?: string };
  items?: OrderItem[];
  totalAmount?: number;
  totalValue?: number;
  status: string;
  dispatchStatus?: string;
  assignedTo?: { _id: string; firstName: string; lastName: string };
  orderDate?: string;
  deliveryDate?: string;
  notes?: string;
  createdAt: string;
}

function formatDate(dateStr?: string | Date) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function formatItems(items?: OrderItem[]) {
  if (!items || items.length === 0) return "—";
  return items.map((i) => i.description).filter(Boolean).join(", ") || "—";
}

function formatAmount(amt?: number) {
  const num = Number(amt || 0);
  return `$${num.toFixed(2)}`;
}

function renderOrderStatusPill(status: string) {
  const s = (status || "Draft").toLowerCase();
  if (s === "pending") {
    return <span className="px-3 py-1 rounded-md text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">Pending</span>;
  }
  if (s === "shipped") {
    return <span className="px-3 py-1 rounded-md text-xs font-semibold bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">Shipped</span>;
  }
  if (s === "delivered" || s === "completed") {
    return <span className="px-3 py-1 rounded-md text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">Delivered</span>;
  }
  if (s === "confirmed") {
    return <span className="px-3 py-1 rounded-md text-xs font-semibold bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">Confirmed</span>;
  }
  if (s === "cancelled") {
    return <span className="px-3 py-1 rounded-md text-xs font-semibold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">Cancelled</span>;
  }
  return <span className="px-3 py-1 rounded-md text-xs font-semibold bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300">{status || "Draft"}</span>;
}

function renderDispatchStatusPill(dispatchStatus?: string) {
  const d = (dispatchStatus || "Not Dispatched").toLowerCase();
  if (d === "dispatched") {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
        <Truck size={14} />
        <span>Dispatched</span>
      </span>
    );
  }
  if (d === "delivered") {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
        <CheckCircle2 size={14} />
        <span>Delivered</span>
      </span>
    );
  }
  if (d === "pending dispatch" || d === "pending") {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
        <Clock size={14} />
        <span>Pending Dispatch</span>
      </span>
    );
  }
  if (d === "returned") {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
        <Package size={14} />
        <span>Returned</span>
      </span>
    );
  }
  if (d === "not applicable") {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium bg-gray-500/10 text-gray-500 dark:text-gray-400 border border-gray-500/20">
        <XCircle size={14} />
        <span>Not Applicable</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium bg-background-secondary text-foreground-secondary border border-border">
      <Truck size={14} className="text-foreground-muted" />
      <span>{dispatchStatus || "Not Dispatched"}</span>
    </span>
  );
}

function OrderDispatchContent() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [dispatchFilter, setDispatchFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Modal States
  const [isEntryModalOpen, setIsEntryModalOpen] = useState(false);
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [dispatchStatusVal, setDispatchStatusVal] = useState("Pending Dispatch");
  const [assignedUserId, setAssignedUserId] = useState("");
  const [deliveryDateVal, setDeliveryDateVal] = useState("");
  const [notesVal, setNotesVal] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { hasAccess, canWrite, loading: permLoading } = usePermission("invoices");

  const fetchOrders = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const [ordersRes, usersRes] = await Promise.all([
        fetch("/api/orders"),
        fetch("/api/users"),
      ]);

      const ordersData = await ordersRes.json();
      const usersData = await usersRes.json();

      if (ordersData.success) setOrders(ordersData.data);
      if (usersData.success) setUsers(usersData.data);
    } catch (error) {
      console.error("Failed to fetch dispatch data:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    fetchOrders();
  }, [fetchOrders]);

  const handleOpenEntryModal = (order: Order | null = null) => {
    if (order) {
      setSelectedOrder(order);
      setSelectedOrderId(order._id);
      setDispatchStatusVal(order.dispatchStatus || "Pending Dispatch");
      setAssignedUserId(order.assignedTo?._id || "");
      setDeliveryDateVal(order.deliveryDate ? new Date(order.deliveryDate).toISOString().split("T")[0] : "");
      setNotesVal(order.notes || "");
    } else {
      setSelectedOrder(null);
      setSelectedOrderId(orders[0]?._id || "");
      setDispatchStatusVal("Pending Dispatch");
      setAssignedUserId("");
      setDeliveryDateVal("");
      setNotesVal("");
    }
    setIsEntryModalOpen(true);
  };

  const handleOpenUserModal = () => {
    if (orders.length > 0 && !selectedOrderId) {
      setSelectedOrderId(orders[0]._id);
    }
    setIsUserModalOpen(true);
  };

  const handleSaveDispatchEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderId) {
      alert("Please select an order.");
      return;
    }

    try {
      setIsSubmitting(true);
      const payload: any = {
        dispatchStatus: dispatchStatusVal,
        notes: notesVal,
      };

      if (assignedUserId) payload.assignedTo = assignedUserId;
      if (deliveryDateVal) payload.deliveryDate = deliveryDateVal;

      const res = await fetch(`/api/orders/${selectedOrderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setIsEntryModalOpen(false);
        setIsUserModalOpen(false);
        fetchOrders(true);
      } else {
        const err = await res.json();
        alert(err.error || "Failed to update dispatch entry.");
      }
    } catch (error) {
      console.error("Error saving dispatch entry:", error);
      alert("An error occurred while saving.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredOrders = orders.filter((o) => {
    const s = (o.dispatchStatus || "Not Dispatched").toLowerCase();
    const filterLower = dispatchFilter.toLowerCase();
    const statusMatches = filterLower === "all" || s === filterLower;

    const searchLower = searchQuery.toLowerCase();
    const orderNoMatches = o.orderNumber?.toLowerCase().includes(searchLower) || o._id?.toLowerCase().includes(searchLower);
    const custMatches = `${o.customer?.firstName || ""} ${o.customer?.lastName || ""} ${o.customer?.company || ""}`.toLowerCase().includes(searchLower);
    const searchMatches = !searchQuery || orderNoMatches || custMatches;

    return statusMatches && searchMatches;
  });

  if (!mounted || permLoading) {
    return (
      <div className="h-[80vh] flex flex-col items-center justify-center">
        <Loader2 className="w-12 h-12 text-accent animate-spin mb-4" />
        <p className="text-sm font-bold text-foreground-muted uppercase tracking-[0.2em]">
          Loading Dispatch Module...
        </p>
      </div>
    );
  }

  if (!hasAccess) {
    return (
      <div className="h-[80vh] flex flex-col items-center justify-center text-center p-6 space-y-4">
        <div className="p-4 bg-danger/10 text-danger rounded-full">
          <Shield size={48} className="animate-pulse" />
        </div>
        <div className="max-w-md space-y-2">
          <h2 className="text-2xl font-black tracking-tight text-foreground">Access Denied</h2>
          <p className="text-sm text-foreground-secondary leading-relaxed">
            You do not have permission to view the Order Dispatch section.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in p-2 sm:p-4">
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-3xl font-black tracking-tight text-foreground">
          Order Dispatch
        </h1>

        <div className="flex flex-wrap items-center gap-3">
          {/* Refresh Button */}
          <button
            onClick={() => fetchOrders(true)}
            disabled={refreshing}
            className="flex items-center gap-2 px-4 py-2.5 bg-surface hover:bg-surface-hover border border-border text-foreground rounded-xl text-sm font-bold transition-all shadow-sm cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin text-accent" : ""} />
            <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
          </button>

          {/* Add Dispatch Entry Button */}
          {canWrite && (
            <button
              onClick={() => handleOpenEntryModal()}
              className="flex items-center gap-2 px-5 py-2.5 bg-[#5B46F6] hover:bg-[#4C35E6] text-white rounded-xl text-sm font-bold transition-all shadow-md shadow-[#5B46F6]/25 active:scale-95 cursor-pointer"
            >
              <Plus size={16} />
              <span>+ Add Dispatch Entry</span>
            </button>
          )}

          {/* Add User Button */}
          {canWrite && (
            <button
              onClick={() => handleOpenUserModal()}
              className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold transition-all shadow-md shadow-blue-600/25 active:scale-95 cursor-pointer"
            >
              <User size={15} />
              <span>Add User</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter by Dispatch Status Card */}
      <div className="bg-surface border border-border rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold text-foreground-secondary">
              Filter by Dispatch Status:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {[
                { label: "All", value: "all" },
                { label: "Pending Dispatch", value: "Pending Dispatch" },
                { label: "Dispatched", value: "Dispatched" },
                { label: "Delivered", value: "Delivered" },
                { label: "Not Applicable", value: "Not Applicable" },
              ].map((item) => {
                const isActive = dispatchFilter.toLowerCase() === item.value.toLowerCase();
                return (
                  <button
                    key={item.value}
                    onClick={() => setDispatchFilter(item.value)}
                    className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      isActive
                        ? "bg-[#5B46F6] text-white shadow-md shadow-[#5B46F6]/20"
                        : "bg-background-secondary text-foreground-secondary hover:bg-surface-hover hover:text-foreground border border-border/50"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Search Input */}
          <div className="flex items-center gap-2 bg-background-secondary border border-border rounded-xl px-3.5 py-2 w-full md:w-64">
            <Search size={15} className="text-foreground-muted" />
            <input
              type="text"
              placeholder="Search dispatch orders..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-transparent border-none outline-none text-xs text-foreground placeholder-foreground-muted w-full font-medium"
            />
          </div>
        </div>
      </div>

      {/* Dispatch Orders Table Card */}
      <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-sm min-h-[350px] flex flex-col justify-between">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-center my-auto">
            <Loader2 className="w-8 h-8 text-accent animate-spin mb-3" />
            <p className="text-sm font-medium text-foreground-secondary">
              Loading dispatch orders...
            </p>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center my-auto space-y-2">
            <Truck size={40} className="text-foreground-muted opacity-40" />
            <p className="text-sm font-semibold text-foreground-secondary">
              No dispatch orders found matching your criteria.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-border bg-background-secondary/40 text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
                  <th className="px-5 py-4">ORDER ID</th>
                  <th className="px-5 py-4">CUSTOMER</th>
                  <th className="px-5 py-4">ORDER DATE</th>
                  <th className="px-5 py-4">ITEMS</th>
                  <th className="px-5 py-4">AMOUNT ($)</th>
                  <th className="px-5 py-4">ORDER STATUS</th>
                  <th className="px-5 py-4">DISPATCH STATUS</th>
                  <th className="px-5 py-4">ASSIGNED USER</th>
                  <th className="px-5 py-4 text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-medium">
                {filteredOrders.map((order) => {
                  const customerDisplay = order.customer
                    ? `${order.customer.firstName || ""} ${order.customer.lastName || ""}`.trim() || order.customer.company || "Unknown"
                    : "No Customer";

                  const assignedUserDisplay = order.assignedTo
                    ? `${order.assignedTo.firstName || ""} ${order.assignedTo.lastName || ""}`.trim()
                    : "Unassigned";

                  return (
                    <tr key={order._id} className="hover:bg-surface-hover/50 transition-colors">
                      <td className="px-5 py-4 font-bold text-foreground text-xs font-mono">
                        {order.orderNumber || order._id}
                      </td>
                      <td className="px-5 py-4 text-sm font-bold text-foreground">
                        {customerDisplay}
                      </td>
                      <td className="px-5 py-4 text-xs font-medium text-foreground-secondary whitespace-nowrap">
                        {formatDate(order.orderDate || order.createdAt)}
                      </td>
                      <td className="px-5 py-4 text-xs font-medium text-foreground-secondary max-w-[180px] truncate" title={formatItems(order.items)}>
                        {formatItems(order.items)}
                      </td>
                      <td className="px-5 py-4 font-bold text-foreground text-sm">
                        {formatAmount(order.totalAmount ?? order.totalValue)}
                      </td>
                      <td className="px-5 py-4">
                        {renderOrderStatusPill(order.status)}
                      </td>
                      <td className="px-5 py-4">
                        {renderDispatchStatusPill(order.dispatchStatus)}
                      </td>
                      <td className="px-5 py-4 text-xs font-medium text-foreground-secondary">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-background-secondary border border-border">
                          <User size={12} className="text-foreground-muted" />
                          <span>{assignedUserDisplay}</span>
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {canWrite && (
                            <button
                              onClick={() => handleOpenEntryModal(order)}
                              className="px-3 py-1.5 bg-[#5B46F6]/10 hover:bg-[#5B46F6]/20 border border-[#5B46F6]/20 text-[#5B46F6] dark:text-purple-400 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
                              title="Update Dispatch Entry"
                            >
                              <Edit size={13} />
                              <span>Update</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ADD / UPDATE DISPATCH ENTRY MODAL */}
      <Modal
        isOpen={isEntryModalOpen}
        onClose={() => setIsEntryModalOpen(false)}
        title={
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Truck size={20} />
            </div>
            <span className="text-lg font-bold text-foreground">Add/Update Dispatch Entry</span>
          </div>
        }
        className="max-w-md"
      >
        <form onSubmit={handleSaveDispatchEntry} className="space-y-4 pt-1">
          {/* Select Order ID */}
          <div>
            <label className="text-xs font-semibold text-foreground-secondary mb-1.5 block">
              Select Order ID <span className="text-danger">*</span>
            </label>
            <select
              required
              value={selectedOrderId}
              onChange={(e) => setSelectedOrderId(e.target.value)}
              className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground focus:border-accent outline-none font-medium cursor-pointer"
            >
              <option value="">-- Select an Order --</option>
              {orders.map((o) => (
                <option key={o._id} value={o._id}>
                  {o.orderNumber || o._id} — {o.customer?.firstName || ""} {o.customer?.lastName || ""} (${o.totalAmount || 0})
                </option>
              ))}
            </select>
          </div>

          {/* Dispatch Status */}
          <div>
            <label className="text-xs font-semibold text-foreground-secondary mb-1.5 block">
              Dispatch Status <span className="text-danger">*</span>
            </label>
            <select
              value={dispatchStatusVal}
              onChange={(e) => setDispatchStatusVal(e.target.value)}
              className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground focus:border-accent outline-none font-medium cursor-pointer"
            >
              <option value="Pending Dispatch">Pending Dispatch</option>
              <option value="Dispatched">Dispatched</option>
              <option value="Delivered">Delivered</option>
              <option value="Not Applicable (e.g., Digital Product)">Not Applicable (e.g., Digital Product)</option>
            </select>
          </div>

          {/* Notes (Optional) */}
          <div>
            <label className="text-xs font-semibold text-foreground-secondary mb-1.5 block">
              Notes (Optional)
            </label>
            <textarea
              rows={3}
              placeholder=""
              value={notesVal}
              onChange={(e) => setNotesVal(e.target.value)}
              className="w-full bg-background border border-border rounded-xl p-3 text-sm text-foreground focus:border-accent outline-none font-medium resize-y"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-3">
            <button
              type="button"
              onClick={() => setIsEntryModalOpen(false)}
              className="px-5 py-2 border border-border rounded-xl text-sm font-semibold text-foreground hover:bg-surface-hover transition-all cursor-pointer bg-surface"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 bg-[#5B46F6] hover:bg-[#4C35E6] active:scale-95 text-white rounded-xl text-sm font-semibold shadow-md shadow-[#5B46F6]/20 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : null}
              <span>Save Dispatch</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* ADD / ASSIGN USER MODAL */}
      <Modal
        isOpen={isUserModalOpen}
        onClose={() => setIsUserModalOpen(false)}
        title="Add & Assign Dispatch User"
        className="max-w-md"
      >
        <form onSubmit={handleSaveDispatchEntry} className="space-y-5">
          <div>
            <label className="text-xs font-bold text-foreground-secondary uppercase tracking-wider mb-2 block">
              Target Order <span className="text-danger">*</span>
            </label>
            <select
              required
              value={selectedOrderId}
              onChange={(e) => setSelectedOrderId(e.target.value)}
              className="w-full bg-background-secondary border border-border rounded-xl px-4 py-3 text-sm text-foreground focus:border-accent outline-none font-medium cursor-pointer"
            >
              <option value="">Select Order</option>
              {orders.map((o) => (
                <option key={o._id} value={o._id}>
                  Order #{o.orderNumber || o._id} ({o.customer?.firstName || ""} {o.customer?.lastName || ""})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-bold text-foreground-secondary uppercase tracking-wider mb-2 block">
              Dispatch User / Staff Member <span className="text-danger">*</span>
            </label>
            <select
              required
              value={assignedUserId}
              onChange={(e) => setAssignedUserId(e.target.value)}
              className="w-full bg-background-secondary border border-border rounded-xl px-4 py-3 text-sm text-foreground focus:border-accent outline-none font-medium cursor-pointer"
            >
              <option value="">Select Staff User</option>
              {users.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.firstName || ""} {u.lastName || ""} — {u.role || "User"} ({u.email || ""})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
            <button
              type="button"
              onClick={() => setIsUserModalOpen(false)}
              className="px-6 py-2.5 rounded-xl text-sm font-bold text-foreground-secondary hover:text-foreground hover:bg-surface-hover transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white rounded-xl text-sm font-bold shadow-lg shadow-blue-600/25 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}
              <span>Assign User</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function OrderDispatchPage() {
  return (
    <Suspense
      fallback={
        <div className="h-[80vh] flex flex-col items-center justify-center">
          <Loader2 className="w-12 h-12 text-accent animate-spin mb-4" />
          <p className="text-sm font-bold text-foreground-muted uppercase tracking-[0.2em]">
            Loading Order Dispatch...
          </p>
        </div>
      }
    >
      <OrderDispatchContent />
    </Suspense>
  );
}
