"use client";

import { useState, useEffect, useCallback, useRef, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, Search, Package, Edit, Loader2, Trash2, Shield, Truck, Clock, Save, X, Eye, UserPlus, User, CheckCircle2 } from "lucide-react";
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
  department?: string;
  orderDate?: string;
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

function renderDispatchStatus(dispatchStatus?: string) {
  const d = (dispatchStatus || "Not Dispatched").toLowerCase();
  if (d === "dispatched") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400">
        <Truck size={14} />
        <span>Dispatched</span>
      </span>
    );
  }
  if (d === "delivered") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
        <Truck size={14} />
        <span>Delivered</span>
      </span>
    );
  }
  if (d === "pending dispatch" || d === "pending") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
        <Clock size={14} />
        <span>Pending Dispatch</span>
      </span>
    );
  }
  if (d === "returned") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
        <Package size={14} />
        <span>Returned</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground-secondary">
      <Truck size={14} className="text-foreground-muted" />
      <span>{dispatchStatus || "Not Dispatched"}</span>
    </span>
  );
}

function OrdersContent() {
  const searchParams = useSearchParams();
  const [searchQuery, setSearchQuery] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);
  const [customers, setCustomers] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [dispatchFilter, setDispatchFilter] = useState("all");

  // Modal & Form States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [editingOrderNumber, setEditingOrderNumber] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [linkedLeadId, setLinkedLeadId] = useState<string | null>(null);
  const handledActionRef = useRef(false);

  // Quick Add Customer Inline Form States
  const [showQuickAddCustomer, setShowQuickAddCustomer] = useState(false);
  const [quickFirstName, setQuickFirstName] = useState("");
  const [quickLastName, setQuickLastName] = useState("");
  const [quickEmail, setQuickEmail] = useState("");
  const [quickPhone, setQuickPhone] = useState("");
  const [quickCompany, setQuickCompany] = useState("");
  const [isCreatingQuickCustomer, setIsCreatingQuickCustomer] = useState(false);

  // Form Fields
  const [selectedCustomer, setSelectedCustomer] = useState("");
  const [orderDate, setOrderDate] = useState("");
  const [items, setItems] = useState<OrderItem[]>([]);
  const [newItemName, setNewItemName] = useState("");
  const [newItemQty, setNewItemQty] = useState<number | "">(1);
  const [newItemPrice, setNewItemPrice] = useState<number | "">(0);
  const [totalAmount, setTotalAmount] = useState<number>(0);
  const [orderStatus, setOrderStatus] = useState("Draft");
  const [dispatchStatus, setDispatchStatus] = useState("Not Dispatched");
  const [notes, setNotes] = useState("");

  const { hasAccess, canWrite, loading: permLoading } = usePermission("invoices");

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [ordersRes, customersRes] = await Promise.all([
        fetch(`/api/orders`),
        fetch("/api/contacts"),
      ]);

      const ordersData = await ordersRes.json();
      const customersData = await customersRes.json();

      if (ordersData.success) setOrders(ordersData.data);
      if (customersData.success) setCustomers(customersData.data);
    } catch (error) {
      console.error("Failed to fetch order data:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (searchParams.get("dispatch") === "true" && mounted) {
      setDispatchFilter("Dispatched");
    }
  }, [searchParams, mounted]);

  // Read URL params (for creating order from Lead or Contact module)
  useEffect(() => {
    if (searchParams.get("action") === "add" && mounted && !handledActionRef.current) {
      handledActionRef.current = true;
      const paramCustomerId = searchParams.get("customerId");
      const paramName = searchParams.get("name");
      const paramEmail = searchParams.get("email");
      const paramCompany = searchParams.get("company");
      const paramPhone = searchParams.get("phone");
      const paramAmount = searchParams.get("amount");
      const paramLeadId = searchParams.get("leadId");

      if (paramCustomerId) {
        setSelectedCustomer(paramCustomerId);
      } else if (paramName || paramEmail) {
        // Try matching existing customer
        const matched = customers.find(
          (c) =>
            (paramEmail && c.email?.toLowerCase() === paramEmail.toLowerCase()) ||
            (paramName && `${c.firstName || ""} ${c.lastName || ""}`.trim().toLowerCase() === paramName.toLowerCase()) ||
            (paramCompany && c.company?.toLowerCase() === paramCompany.toLowerCase())
        );

        if (matched) {
          setSelectedCustomer(matched._id);
        } else if (paramName) {
          // Pre-fill quick add customer form
          const parts = paramName.trim().split(" ");
          setQuickFirstName(parts[0] || "");
          setQuickLastName(parts.slice(1).join(" ") || "");
          setQuickEmail(paramEmail || "");
          setQuickPhone(paramPhone || "");
          setQuickCompany(paramCompany || "");
          setShowQuickAddCustomer(true);
        }
      }

      if (paramAmount && Number(paramAmount) > 0) {
        setTotalAmount(Number(paramAmount));
      }
      if (paramLeadId) {
        setLinkedLeadId(paramLeadId);
      }

      setIsModalOpen(true);
    }
  }, [searchParams, mounted, customers]);

  const resetForm = () => {
    const today = new Date().toISOString().split("T")[0];
    setSelectedCustomer("");
    setOrderDate(today);
    setItems([]);
    setNewItemName("");
    setNewItemQty(1);
    setNewItemPrice(0);
    setTotalAmount(0);
    setOrderStatus("Draft");
    setDispatchStatus("Not Dispatched");
    setNotes("");
    setEditingOrderId(null);
    setEditingOrderNumber(null);
    setLinkedLeadId(null);

    // Reset quick customer form
    setShowQuickAddCustomer(false);
    setQuickFirstName("");
    setQuickLastName("");
    setQuickEmail("");
    setQuickPhone("");
    setQuickCompany("");
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    resetForm();
    if (typeof window !== "undefined") {
      window.history.replaceState({}, "", "/orders");
    }
  };

  const handleOpenModal = (order: Order | null = null) => {
    const today = new Date().toISOString().split("T")[0];

    if (order) {
      setEditingOrderId(order._id);
      setEditingOrderNumber(order.orderNumber);
      setSelectedCustomer(order.customer?._id || (order.customer as any) || "");
      setOrderDate(order.orderDate ? new Date(order.orderDate).toISOString().split("T")[0] : today);
      setItems(order.items || []);

      const amt = order.totalAmount ?? order.totalValue ?? 0;
      setTotalAmount(amt);

      setOrderStatus(order.status || "Draft");
      setDispatchStatus(order.dispatchStatus || "Not Dispatched");
      setNotes(order.notes || "");
    } else {
      resetForm();
    }

    setIsModalOpen(true);
  };

  const handleQuickCreateCustomer = async () => {
    if (!quickFirstName.trim()) {
      alert("Please enter first name for quick customer creation.");
      return;
    }

    try {
      setIsCreatingQuickCustomer(true);
      const res = await fetch("/api/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: quickFirstName.trim(),
          lastName: quickLastName.trim(),
          email: quickEmail.trim(),
          phone: quickPhone.trim(),
          company: quickCompany.trim(),
          status: "Customer",
        }),
      });

      const data = await res.json();
      if (data.success && data.data?._id) {
        setCustomers((prev) => [data.data, ...prev]);
        setSelectedCustomer(data.data._id);
        setShowQuickAddCustomer(false);
      } else {
        alert(data.error || "Failed to create quick customer.");
      }
    } catch (err) {
      console.error("Quick create customer error:", err);
      alert("An error occurred creating customer.");
    } finally {
      setIsCreatingQuickCustomer(false);
    }
  };

  const handleAddItem = () => {
    if (!newItemName.trim()) return;
    const qty = Math.max(1, Number(newItemQty) || 1);
    const price = Math.max(0, Number(newItemPrice) || 0);
    const itemTotal = qty * price;

    const newItem: OrderItem = {
      description: newItemName.trim(),
      quantity: qty,
      unitPrice: price,
      total: itemTotal,
    };

    const updatedItems = [...items, newItem];
    setItems(updatedItems);

    const newTotal = updatedItems.reduce((acc, curr) => acc + curr.total, 0);
    setTotalAmount(newTotal);

    setNewItemName("");
    setNewItemQty(1);
    setNewItemPrice(0);
  };

  const handleRemoveItem = (index: number) => {
    const updatedItems = items.filter((_, i) => i !== index);
    setItems(updatedItems);
    const newTotal = updatedItems.reduce((acc, curr) => acc + curr.total, 0);
    setTotalAmount(newTotal);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) {
      alert("Please select a customer or use Quick Add Customer.");
      return;
    }

    try {
      setIsSubmitting(true);

      const payload = {
        customer: selectedCustomer,
        orderDate: orderDate || new Date().toISOString().split("T")[0],
        items,
        totalAmount: Number(totalAmount) || 0,
        totalValue: Number(totalAmount) || 0,
        status: orderStatus,
        dispatchStatus,
        notes,
      };

      const url = editingOrderId ? `/api/orders/${editingOrderId}` : "/api/orders";
      const method = editingOrderId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        // If created from a Lead, update lead status to won
        if (linkedLeadId) {
          try {
            await fetch(`/api/leads/${linkedLeadId}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ status: "won" }),
            });
          } catch (err) {
            console.error("Failed to update lead status to won:", err);
          }
        }

        handleCloseModal();
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || "Failed to save order.");
      }
    } catch (error) {
      console.error("Failed to save order:", error);
      alert("An error occurred while saving the order.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this order?")) return;
    try {
      const res = await fetch(`/api/orders/${id}`, { method: "DELETE" });
      if (res.ok) fetchData();
    } catch (error) {
      console.error("Failed to delete order:", error);
    }
  };

  const filtered = orders.filter((o) => {
    const searchLower = searchQuery.toLowerCase();
    const orderNoMatches = o.orderNumber?.toLowerCase().includes(searchLower) || o._id?.toLowerCase().includes(searchLower);
    const custCompanyMatches = o.customer?.company?.toLowerCase().includes(searchLower);
    const custNameMatches = `${o.customer?.firstName || ""} ${o.customer?.lastName || ""}`.toLowerCase().includes(searchLower);
    const searchMatches = orderNoMatches || custCompanyMatches || custNameMatches;

    // Status Filter
    let statusMatches = true;
    if (statusFilter !== "all") {
      const s = (o.status || "").toLowerCase();
      const sf = statusFilter.toLowerCase();
      if (sf === "new") statusMatches = s === "new" || s === "draft";
      else if (sf === "completed") statusMatches = s === "completed" || s === "delivered";
      else statusMatches = s === sf;
    }

    // Dispatch Filter
    const dispatchMatches = dispatchFilter === "all" || (o.dispatchStatus || "Not Dispatched").toLowerCase() === dispatchFilter.toLowerCase();

    return searchMatches && statusMatches && dispatchMatches;
  });

  if (!mounted || permLoading) {
    return (
      <div className="h-[80vh] flex flex-col items-center justify-center">
        <Loader2 className="w-12 h-12 text-accent animate-spin mb-4" />
        <p className="text-sm font-bold text-foreground-muted uppercase tracking-[0.2em]">
          Checking Access...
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
            You do not have the required permissions to access the Orders module.
            Please contact your organization administrator to request access.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Order List</h1>
        </div>
        {canWrite && (
          <button
            onClick={() => handleOpenModal()}
            className="flex items-center gap-2 px-5 py-2.5 bg-[#5B46F6] hover:bg-[#4C35E6] text-white rounded-xl text-sm font-bold transition-all shadow-md shadow-[#5B46F6]/25 active:scale-95 cursor-pointer"
          >
            <Plus size={18} />
            <span>Add New Order</span>
          </button>
        )}
      </div>

      {/* Top Filter Card */}
      <div className="bg-surface border border-border rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold text-foreground-secondary">
              Filter by Order Status:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {["all", "New", "Pending", "Confirmed", "Completed", "Cancelled"].map((s) => {
                const isActive = statusFilter.toLowerCase() === s.toLowerCase();
                return (
                  <button
                    key={s}
                    onClick={() => setStatusFilter(s)}
                    className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      isActive
                        ? "bg-[#5B46F6] text-white shadow-md shadow-[#5B46F6]/20"
                        : "bg-background-secondary text-foreground-secondary hover:bg-surface-hover hover:text-foreground"
                    }`}
                  >
                    {s.charAt(0).toUpperCase() + s.slice(1)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Search bar & Dispatch Filter */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 bg-background-secondary border border-border rounded-xl px-3.5 py-2">
              <Search size={15} className="text-foreground-muted" />
              <input
                type="text"
                placeholder="Search orders..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-transparent border-none outline-none text-xs text-foreground placeholder-foreground-muted w-36 sm:w-44 font-medium"
              />
            </div>

            <select
              value={dispatchFilter}
              onChange={(e) => setDispatchFilter(e.target.value)}
              className="bg-background-secondary border border-border rounded-xl px-3 py-2 text-xs text-foreground font-semibold outline-none focus:border-accent cursor-pointer"
            >
              <option value="all">Dispatch Status: All</option>
              <option value="Not Dispatched">Not Dispatched</option>
              <option value="Pending Dispatch">Pending Dispatch</option>
              <option value="Dispatched">Dispatched</option>
              <option value="Delivered">Delivered</option>
              <option value="Returned">Returned</option>
              <option value="Not Applicable">Not Applicable</option>
            </select>
          </div>
        </div>
      </div>

      {/* Order List Table Card */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 bg-surface border border-border rounded-2xl shadow-sm">
          <Loader2 className="w-10 h-10 text-accent animate-spin mb-4" />
          <p className="text-sm font-medium text-foreground-secondary">Loading order records...</p>
        </div>
      ) : (
        <div className="bg-surface border border-border rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-border bg-background-secondary/40 text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
                  <th className="px-5 py-4">ORDER ID</th>
                  <th className="px-5 py-4">CUSTOMER</th>
                  <th className="px-5 py-4">DATE</th>
                  <th className="px-5 py-4">ITEMS</th>
                  <th className="px-5 py-4">AMOUNT ($)</th>
                  <th className="px-5 py-4">ORDER STATUS</th>
                  <th className="px-5 py-4">DISPATCH STATUS</th>
                  <th className="px-5 py-4 text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-medium">
                {filtered.map((order) => {
                  const customerDisplay = order.customer
                    ? `${order.customer.firstName || ""} ${order.customer.lastName || ""}`.trim() || order.customer.company || "Unknown"
                    : "No Customer";

                  return (
                    <tr key={order._id} className="hover:bg-surface-hover/50 transition-colors">
                      <td className="px-5 py-4 font-bold text-foreground text-xs font-mono">
                        {order._id || order.orderNumber}
                      </td>
                      <td className="px-5 py-4 text-sm font-medium text-foreground-secondary">
                        <a
                          href="/contacts"
                          className="hover:text-indigo-600 dark:hover:text-indigo-400 font-bold transition-colors"
                          title="View in Contacts"
                        >
                          {customerDisplay}
                        </a>
                      </td>
                      <td className="px-5 py-4 text-xs font-medium text-foreground-secondary whitespace-nowrap">
                        {formatDate(order.orderDate || order.createdAt)}
                      </td>
                      <td className="px-5 py-4 text-xs font-medium text-foreground-secondary max-w-[200px] truncate" title={formatItems(order.items)}>
                        {formatItems(order.items)}
                      </td>
                      <td className="px-5 py-4 font-bold text-foreground text-sm">
                        {formatAmount(order.totalAmount ?? order.totalValue)}
                      </td>
                      <td className="px-5 py-4">
                        {renderOrderStatusPill(order.status)}
                      </td>
                      <td className="px-5 py-4">
                        {renderDispatchStatus(order.dispatchStatus)}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-2.5">
                          <button
                            onClick={() => handleOpenModal(order)}
                            className="text-xs font-bold text-indigo-600 hover:text-indigo-800 dark:text-indigo-400 cursor-pointer"
                          >
                            View
                          </button>
                          {canWrite && (
                            <>
                              <button
                                onClick={() => {
                                  window.location.href = `/leads?action=add&title=${encodeURIComponent(`Order ${order.orderNumber || order._id} Follow-up`)}&company=${encodeURIComponent(order.customer?.company || "")}&value=${order.totalAmount || 0}`;
                                }}
                                className="p-1 rounded text-foreground-muted hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
                                title="Create Follow-up Lead from Order"
                              >
                                <UserPlus size={15} />
                              </button>
                              <button
                                onClick={() => handleOpenModal(order)}
                                className="p-1 rounded text-foreground-muted hover:text-accent transition-colors cursor-pointer"
                                title="Edit Order"
                              >
                                <Edit size={15} />
                              </button>
                              <button
                                onClick={() => handleDelete(order._id)}
                                className="p-1 rounded text-foreground-muted hover:text-danger transition-colors cursor-pointer"
                                title="Delete Order"
                              >
                                <Trash2 size={15} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-5 py-12 text-center text-foreground-muted italic">
                      No order records found. Click "Add New Order" to add one.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CREATE / EDIT ORDER MODAL */}
      <Modal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        title={editingOrderId ? `Edit Order ${editingOrderNumber || editingOrderId}` : "Create New Order"}
        className="max-w-4xl"
      >
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Customer Selector & Order Date Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-bold text-foreground-secondary uppercase tracking-wider block">
                  Customer <span className="text-danger">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowQuickAddCustomer(!showQuickAddCustomer)}
                  className="text-xs font-bold text-[#5B46F6] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  {showQuickAddCustomer ? "Hide Quick Add" : "+ Quick Add Customer"}
                </button>
              </div>

              {/* Inline Quick Add Customer Form */}
              {showQuickAddCustomer && (
                <div className="p-3.5 bg-background-secondary/80 border border-indigo-500/30 rounded-xl mb-3 space-y-3">
                  <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                    <User size={14} />
                    <span>Quick Add New Customer</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      placeholder="First Name *"
                      value={quickFirstName}
                      onChange={(e) => setQuickFirstName(e.target.value)}
                      className="bg-background border border-border rounded-lg px-3 py-2 text-xs text-foreground focus:border-accent outline-none"
                    />
                    <input
                      type="text"
                      placeholder="Last Name"
                      value={quickLastName}
                      onChange={(e) => setQuickLastName(e.target.value)}
                      className="bg-background border border-border rounded-lg px-3 py-2 text-xs text-foreground focus:border-accent outline-none"
                    />
                    <input
                      type="email"
                      placeholder="Email"
                      value={quickEmail}
                      onChange={(e) => setQuickEmail(e.target.value)}
                      className="bg-background border border-border rounded-lg px-3 py-2 text-xs text-foreground focus:border-accent outline-none"
                    />
                    <input
                      type="text"
                      placeholder="Phone"
                      value={quickPhone}
                      onChange={(e) => setQuickPhone(e.target.value)}
                      className="bg-background border border-border rounded-lg px-3 py-2 text-xs text-foreground focus:border-accent outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    placeholder="Company Name"
                    value={quickCompany}
                    onChange={(e) => setQuickCompany(e.target.value)}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-xs text-foreground focus:border-accent outline-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleQuickCreateCustomer}
                      disabled={isCreatingQuickCustomer}
                      className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                    >
                      {isCreatingQuickCustomer && <Loader2 size={12} className="animate-spin" />}
                      <span>Save & Select Customer</span>
                    </button>
                  </div>
                </div>
              )}

              <select
                required
                value={selectedCustomer}
                onChange={(e) => setSelectedCustomer(e.target.value)}
                className="w-full bg-background-secondary border border-border rounded-xl px-4 py-3 text-sm text-foreground focus:border-accent outline-none font-medium cursor-pointer"
              >
                <option value="">Select Customer</option>
                {customers.map((c) => {
                  const label = `${c.firstName || ""} ${c.lastName || ""}`.trim();
                  const detail = c.email ? c.email : c.company ? c.company : "";
                  return (
                    <option key={c._id} value={c._id}>
                      {label} {detail ? `- ${detail}` : ""}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-foreground-secondary uppercase tracking-wider mb-2 block">
                Order Date
              </label>
              <input
                type="date"
                required
                value={orderDate}
                onChange={(e) => setOrderDate(e.target.value)}
                className="w-full bg-background-secondary border border-border rounded-xl px-4 py-3 text-sm text-foreground focus:border-accent outline-none font-medium"
              />
            </div>
          </div>

          {/* Order Items Section */}
          <div className="space-y-3 pt-2">
            <label className="text-sm font-bold text-foreground block">
              Order Items <span className="text-danger">*</span>
            </label>

            {/* Inline Add Item Input Row */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end bg-background-secondary/60 border border-border p-3.5 rounded-xl">
              <div className="sm:col-span-6">
                <label className="text-[11px] font-semibold text-foreground-muted mb-1 block">Item Name</label>
                <input
                  type="text"
                  placeholder="Item Name"
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddItem(); } }}
                  className="w-full bg-background border border-border rounded-lg px-3.5 py-2 text-sm text-foreground focus:border-accent outline-none font-medium"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-[11px] font-semibold text-foreground-muted mb-1 block">Qty</label>
                <input
                  type="number"
                  min="1"
                  value={newItemQty}
                  onChange={(e) => setNewItemQty(e.target.value === "" ? "" : Number(e.target.value))}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-accent outline-none text-center font-medium"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-[11px] font-semibold text-foreground-muted mb-1 block">Unit Price ($)</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={newItemPrice}
                  onChange={(e) => setNewItemPrice(e.target.value === "" ? "" : Number(e.target.value))}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-accent outline-none text-center font-medium"
                />
              </div>

              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="w-full h-[38px] bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold text-xs rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Plus size={16} />
                  <span>Add</span>
                </button>
              </div>
            </div>

            {/* Added Items List Table */}
            {items.length > 0 && (
              <div className="border border-border rounded-xl overflow-hidden bg-background/50 mt-3">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="bg-background-secondary border-b border-border text-[10px] font-bold uppercase tracking-wider text-foreground-muted">
                      <th className="px-4 py-2.5">Item Name</th>
                      <th className="px-4 py-2.5 text-center">Qty</th>
                      <th className="px-4 py-2.5 text-right">Unit Price</th>
                      <th className="px-4 py-2.5 text-right">Total</th>
                      <th className="px-4 py-2.5 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border font-medium">
                    {items.map((item, index) => (
                      <tr key={index} className="hover:bg-surface-hover/30">
                        <td className="px-4 py-2.5 font-bold text-foreground">{item.description}</td>
                        <td className="px-4 py-2.5 text-center text-foreground-secondary">{item.quantity}</td>
                        <td className="px-4 py-2.5 text-right text-foreground-secondary">${item.unitPrice.toLocaleString()}</td>
                        <td className="px-4 py-2.5 text-right font-bold text-foreground">${item.total.toLocaleString()}</td>
                        <td className="px-4 py-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(index)}
                            className="p-1 text-danger hover:bg-danger/10 rounded transition-colors cursor-pointer"
                            title="Remove Item"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Totals & Statuses Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
            <div>
              <label className="text-xs font-bold text-foreground-secondary uppercase tracking-wider mb-2 block">
                Total Amount ($) <span className="text-danger">*</span>
              </label>
              <input
                type="number"
                required
                min="0"
                step="any"
                value={totalAmount}
                onChange={(e) => setTotalAmount(Number(e.target.value))}
                className="w-full bg-background-secondary border border-border rounded-xl px-4 py-3 text-sm font-bold text-foreground focus:border-accent outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-foreground-secondary uppercase tracking-wider mb-2 block">
                Order Status
              </label>
              <select
                value={orderStatus}
                onChange={(e) => setOrderStatus(e.target.value)}
                className="w-full bg-background-secondary border border-border rounded-xl px-4 py-3 text-sm text-foreground focus:border-accent outline-none font-medium cursor-pointer"
              >
                <option value="Draft">Draft</option>
                <option value="Pending">Pending</option>
                <option value="Confirmed">Confirmed</option>
                <option value="Processing">Processing</option>
                <option value="Shipped">Shipped</option>
                <option value="Delivered">Delivered</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-foreground-secondary uppercase tracking-wider mb-2 block">
                Dispatch Status
              </label>
              <select
                value={dispatchStatus}
                onChange={(e) => setDispatchStatus(e.target.value)}
                className="w-full bg-background-secondary border border-border rounded-xl px-4 py-3 text-sm text-foreground focus:border-accent outline-none font-medium cursor-pointer"
              >
                <option value="Not Dispatched">Not Dispatched</option>
                <option value="Pending Dispatch">Pending Dispatch</option>
                <option value="Dispatched">Dispatched</option>
                <option value="Delivered">Delivered</option>
                <option value="Returned">Returned</option>
                <option value="Not Applicable">Not Applicable</option>
              </select>
            </div>
          </div>

          {/* Notes Section */}
          <div>
            <label className="text-xs font-bold text-foreground-secondary uppercase tracking-wider mb-2 block">
              Notes
            </label>
            <textarea
              rows={3}
              placeholder="Add any additional notes or comments about this order"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-background-secondary border border-border rounded-xl p-4 text-sm text-foreground focus:border-accent outline-none font-medium resize-y"
            />
          </div>

          {/* Form Action Controls */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-6 py-2.5 rounded-xl text-sm font-bold text-foreground-secondary hover:text-foreground hover:bg-surface-hover transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2.5 bg-[#5B46F6] hover:bg-[#4C35E6] active:scale-95 text-white rounded-xl text-sm font-bold shadow-lg shadow-[#5B46F6]/25 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Save size={16} />
              )}
              <span>{editingOrderId ? "Update Order" : "Save Order"}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="h-[80vh] flex flex-col items-center justify-center">
          <Loader2 className="w-12 h-12 text-accent animate-spin mb-4" />
          <p className="text-sm font-bold text-foreground-muted uppercase tracking-[0.2em]">
            Loading Orders...
          </p>
        </div>
      }
    >
      <OrdersContent />
    </Suspense>
  );
}
