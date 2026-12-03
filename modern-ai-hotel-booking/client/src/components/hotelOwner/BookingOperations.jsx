import { useEffect, useState } from "react";
import {
  CalendarDays,
  DoorOpen,
  Clock,
  Wallet,
  Search,
  RefreshCw,
  Download,
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { ownerRequest } from "../../api/ownerApi";

const statuses = {
  PENDING: "Chờ xử lý",
  PENDING_PAYMENT: "Chờ thanh toán",
  CONFIRMED: "Đã xác nhận",
  CHECKED_IN: "Đang lưu trú",
  COMPLETED: "Hoàn tất",
  CANCELLED: "Đã hủy",
  NO_SHOW: "Khách không đến",
  UNPAID: "Chưa thanh toán",
  PAID: "Đã thanh toán",
  REFUNDED: "Đã hoàn tiền",
  SUCCEEDED: "Thành công",
  FAILED: "Thất bại",
};
const overdueLabels = {
  arrival: "Quá ngày nhận · vẫn còn kỳ lưu trú",
  stay: "Đã hết kỳ · chưa Check-in",
  departure: "Quá hạn trả phòng · chưa Check-out",
};
const methods = {
  CASH: "Tiền mặt",
  SEPAY: "SePay",
  ZALOPAY: "ZaloPay",
  STRIPE: "Stripe",
  MOCK: "Mô phỏng",
};
const modes = [
  ["all", "Tổng đơn", ClipboardList],
  ["arrivals", "Nhận phòng hôm nay", DoorOpen],
  ["departures", "Trả phòng hôm nay", CalendarDays],
  ["staying", "Đang lưu trú", CheckCircle2],
  ["unpaid", "Chưa thanh toán", Wallet],
  ["overdue", "Quá hạn lưu trú", Clock],
  ["paymentReview", "Cần đối soát tiền", Wallet],
];
const fmt = (n) =>
  Number.isFinite(Number(n)) ? Number(n).toLocaleString("vi-VN") + " ₫" : "—";
const date = (v, tz, withTime = false) =>
  v
    ? new Date(v).toLocaleString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
        ...(tz ? { timeZone: tz } : {}),
      })
    : "—";
const badge = (s) => (
  <span className={`sy-bo-badge sy-bo-${String(s).toLowerCase()}`}>
    {statuses[s] || s || "—"}
  </span>
);
const initial = (search = "", status = "") => ({
  search,
  status,
  paymentStatus: "",
  roomTypeId: "",
  dateField: "createdAt",
  from: "",
  to: "",
  sort: "newest",
  mode: "all",
  size: 10,
});
const soft = "sy-owner-soft sy-bo-button",
  primary = "sy-owner-primary sy-bo-button";
const errorText = (e) =>
  e.response?.data?.message || e.message || "Không thể tải dữ liệu.";
function exportPage(rows, tz) {
  const cell = (v) => {
    let s = String(v ?? "");
    if (/^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const csv = [
    [
      "Mã đơn",
      "Loại phòng",
      "Nhận phòng",
      "Trả phòng",
      "Số phòng",
      "Tổng tiền VND",
      "Trạng thái",
      "Thanh toán",
      "Phòng đã gán",
    ],
    ...rows.map((b) => [
      b.bookingCode,
      b.roomTypeName,
      date(b.checkIn, tz),
      date(b.checkOut, tz),
      b.rooms,
      b.totalAmount,
      statuses[b.status],
      statuses[b.paymentStatus],
      (b.assignedRooms || []).map((r) => r.roomNumber).join(", "),
    ]),
  ]
    .map((r) => r.map(cell).join(","))
    .join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "SeeYAHH-bookings.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function BookingOperations({
  hotelId,
  types = [],
  Dialog,
  initialSearch = "",
  initialStatus = "",
  initialMode = "all",
  refreshToken,
  onChanged,
}) {
  const [filters, setFilters] = useState(() => ({
    ...initial(initialSearch, initialStatus),
    mode: initialMode,
  }));
  const [page, setPage] = useState(1),
    [data, setData] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);
  const [cancelReason, setCancelReason] = useState("");
  const [detailId, setDetailId] = useState(""),
    [detail, setDetail] = useState(null),
    [detailLoading, setDetailLoading] = useState(false),
    [detailError, setDetailError] = useState(""),
    [selected, setSelected] = useState([]),
    [confirm, setConfirm] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const base = `/hotels/${hotelId}/bookings`;
  const update = (k, v) => {
    setFilters((f) => ({ ...f, [k]: v }));
    setPage(1);
    setLoading(true);
  };
  const reset = () => {
    setFilters(initial());
    setPage(1);
    setLoading(true);
  };
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const timer = setTimeout(() => {
      const q = new URLSearchParams({ ...filters, page });
      ownerRequest("get", `${base}?${q}`)
        .then((d) => {
          if (!active) return;
          setData(d);
          const max = Math.max(1, Math.ceil(d.count / d.size));
          if (page > max) setPage(max);
        })
        .catch((e) => {
          if (active) {
            setError(errorText(e));
            setData(null);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [base, filters, page, revision, refreshToken]);
  useEffect(() => {
    if (!detailId) return;
    let active = true;
    setDetailLoading(true);
    setDetailError("");
    setDetail(null);
    setSelected([]);
    setCancelReason("");
    setConfirm("");
    ownerRequest("get", `${base}/${detailId}`)
      .then((d) => {
        if (active) {
          setDetail(d);
          if (d.actions?.changeRoom || d.actions?.assign)
            setSelected(
              (d.assignedRooms || [])
                .map((r) => String(r.roomId))
                .filter((id) =>
                  (d.availableRooms || []).some((r) => String(r._id) === id),
                ),
            );
          if (requestedAction === "cancel" && d.actions?.cancel)
            setConfirm("cancel");
          if (requestedAction === "checkin" && d.actions?.checkin)
            setConfirm("checkin");
        }
      })
      .catch((e) => {
        if (active) setDetailError(errorText(e));
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [base, detailId, revision]);
  const [requestedAction, setRequestedAction] = useState("");
  const open = (b, action = "") => {
    setRequestedAction(action);
    setDetail(null);
    setDetailId(b._id);
    setDetailError("");
    setSelected([]);
    setConfirm("");
  };
  const close = () => {
    if (!busy) {
      setDetailId("");
      setDetail(null);
      setConfirm("");
    }
  };
  async function perform() {
    if (busy || !detail || !confirm) return;
    setBusy(true);
    setDetailError("");
    try {
      await ownerRequest("patch", `${base}/${detail._id}`, {
        action: confirm,
        ...(confirm === "reconcile" ? { attestStayed: true } : {}),
        ...(["assign", "changeRoom"].includes(confirm)
          ? { roomIds: selected }
          : {}),
        ...(["cancel", "noShow", "paymentReview"].includes(confirm)
          ? { reason: cancelReason.trim() }
          : {}),
      });
      setNotice("Đã cập nhật booking thành công.");
      setRequestedAction("");
      setConfirm("");
      setRevision((r) => r + 1);
      try {
        await onChanged?.();
      } catch {
        /* local refresh is independent */
      }
    } catch (e) {
      setDetailError(errorText(e));
      setConfirm("");
    } finally {
      setBusy(false);
    }
  }
  const rows = data?.rows || [],
    tz = data?.timezone,
    pages = Math.max(1, Math.ceil((data?.count || 0) / filters.size));
  const actionText = {
    noShow: "Xác nhận khách không đến",
    paymentReview: "Ghi nhận kết quả đối soát thanh toán",
    cancel: "Xác nhận hủy đơn chưa thanh toán",
    changeRoom: "Xác nhận cập nhật phòng đã gán",
    cash: "Xác nhận đã thực nhận tiền mặt",
    checkin: "Xác nhận khách đã nhận phòng",
    checkout: "Xác nhận trả phòng và hoàn tất",
    assign: "Xác nhận gán phòng",
    reconcile: "Đối soát đơn đã qua kỳ lưu trú",
  };
  return (
    <div className="sy-bo-root">
      <div className="sy-bo-stats">
        {modes.map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            className={`sy-bo-stat ${filters.mode === key ? "is-active" : ""}`}
            aria-pressed={filters.mode === key}
            onClick={() => update("mode", key)}
          >
            <span>{label}</span>
            <Icon size={20} />
            <strong>{data?.counts?.[key] ?? "—"}</strong>
          </button>
        ))}
      </div>
      {data?.schedule?.length > 0 && (
        <section className="sy-owner-panel sy-bo-panel sy-bo-week">
          <header className="sy-bo-header">
            <div>
              <h2>Lịch nhận & trả phòng · 7 ngày tới</h2>
              <p>
                Số đơn dự kiến, không phải số phòng. Chọn số lượt để xem danh
                sách đúng ngày.
              </p>
            </div>
            <CalendarDays size={23} color="#087e83" />
          </header>
          <div className="sy-bo-week-grid">
            {data.schedule.map((d, i) => (
              <article key={d.date} className={i === 0 ? "is-today" : ""}>
                <strong>
                  {d.date.split("-").reverse().slice(0, 2).join("/")}
                  {i === 0 ? " · Hôm nay" : ""}
                </strong>
                <button
                  type="button"
                  className="sy-bo-arrival"
                  onClick={() => {
                    setFilters((f) => ({
                      ...initial(),
                      size: f.size,
                      mode: "scheduled-arrivals",
                      dateField: "checkIn",
                      from: d.date,
                      to: d.date,
                    }));
                    setPage(1);
                    setLoading(true);
                  }}
                >
                  <span>Nhận</span>
                  <b>{d.arrivals}</b>
                </button>
                <button
                  type="button"
                  className="sy-bo-departure"
                  onClick={() => {
                    setFilters((f) => ({
                      ...initial(),
                      size: f.size,
                      mode: "scheduled-departures",
                      dateField: "checkOut",
                      from: d.date,
                      to: d.date,
                    }));
                    setPage(1);
                    setLoading(true);
                  }}
                >
                  <span>Trả</span>
                  <b>{d.departures}</b>
                </button>
              </article>
            ))}
          </div>
        </section>
      )}
      <section className="sy-owner-panel sy-bo-panel">
        <header className="sy-bo-header">
          <div>
            <p className="sy-owner-kicker">RESERVATION OPERATIONS</p>
            <h2>Trung tâm quản lý đặt phòng</h2>
            <p>
              Quản lý toàn bộ đơn, thanh toán và lịch nhận – trả phòng.{" "}
              {data?.today
                ? `Ngày vận hành: ${data.today.split("-").reverse().join("/")}`
                : ""}
            </p>
          </div>
          <div className="sy-bo-actions">
            <button
              type="button"
              className={soft}
              disabled={loading}
              onClick={() => setRevision((v) => v + 1)}
            >
              <RefreshCw size={16} /> Làm mới
            </button>
            <button
              type="button"
              className={soft}
              disabled={loading || !rows.length}
              onClick={() => exportPage(rows, tz)}
            >
              <Download size={16} /> CSV trang này
            </button>
          </div>
        </header>
        {notice && (
          <div role="status" className="sy-bo-note">
            {notice}{" "}
            <button className="sy-bo-link" onClick={() => setNotice("")}>
              Đóng
            </button>
          </div>
        )}
        <div className="sy-bo-filters">
          <label className="sy-bo-search">
            <span>Tìm kiếm</span>
            <div>
              <Search size={17} />
              <input
                value={filters.search}
                maxLength={120}
                placeholder="Mã đơn, tên, email, SĐT, số phòng…"
                onChange={(e) => update("search", e.target.value)}
              />
            </div>
          </label>
          <label>
            Trạng thái đơn
            <select
              className="sy-owner-input"
              value={filters.status}
              onChange={(e) => update("status", e.target.value)}
            >
              <option value="">Tất cả</option>
              {[
                "PENDING",
                "PENDING_PAYMENT",
                "CONFIRMED",
                "CHECKED_IN",
                "COMPLETED",
                "CANCELLED",
                "NO_SHOW",
              ].map((s) => (
                <option key={s} value={s}>
                  {statuses[s]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Thanh toán
            <select
              className="sy-owner-input"
              value={filters.paymentStatus}
              onChange={(e) => update("paymentStatus", e.target.value)}
            >
              <option value="">Tất cả</option>
              {["UNPAID", "PAID", "REFUNDED"].map((s) => (
                <option key={s} value={s}>
                  {statuses[s]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Loại phòng
            <select
              className="sy-owner-input"
              value={filters.roomTypeId}
              onChange={(e) => update("roomTypeId", e.target.value)}
            >
              <option value="">Tất cả loại phòng</option>
              {types.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Lọc theo ngày
            <select
              className="sy-owner-input"
              value={filters.dateField}
              onChange={(e) => update("dateField", e.target.value)}
            >
              <option value="createdAt">Ngày tạo đơn</option>
              <option value="checkIn">Ngày nhận phòng</option>
              <option value="checkOut">Ngày trả phòng</option>
            </select>
          </label>
          <label>
            Từ ngày
            <input
              className="sy-owner-input"
              type="date"
              value={filters.from}
              max={filters.to || undefined}
              onChange={(e) => update("from", e.target.value)}
            />
          </label>
          <label>
            Đến ngày
            <input
              className="sy-owner-input"
              type="date"
              value={filters.to}
              min={filters.from || undefined}
              onChange={(e) => update("to", e.target.value)}
            />
          </label>
          <label>
            Sắp xếp
            <select
              className="sy-owner-input"
              value={filters.sort}
              onChange={(e) => update("sort", e.target.value)}
            >
              {[
                ["newest", "Mới nhất"],
                ["oldest", "Cũ nhất"],
                ["arrival", "Ngày nhận phòng"],
                ["departure", "Ngày trả phòng"],
                ["amount", "Giá trị cao nhất"],
              ].map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="sy-bo-toolbar">
          <span>
            {loading ? "Đang tải…" : `${data?.count ?? 0} đơn phù hợp`} ·{" "}
            <button className="sy-bo-link" type="button" onClick={reset}>
              Đặt lại bộ lọc
            </button>
          </span>
          <small>Các thẻ thống kê tính trên toàn bộ khách sạn đang chọn.</small>
        </div>
        {error ? (
          <div role="alert" className="sy-bo-error">
            <AlertCircle size={18} />
            {error}
            <button className={soft} onClick={() => setRevision((v) => v + 1)}>
              Thử lại
            </button>
          </div>
        ) : loading ? (
          <div className="sy-bo-skeleton" aria-busy="true">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} />
            ))}
          </div>
        ) : !rows.length ? (
          <div className="sy-bo-empty">
            <ClipboardList size={36} />
            <strong>Không có đơn đặt phòng phù hợp</strong>
            <p>Thử thay đổi điều kiện tìm kiếm.</p>
            <button className={soft} onClick={reset}>
              Đặt lại bộ lọc
            </button>
          </div>
        ) : (
          <div className="sy-bo-table-wrap">
            <table className="sy-bo-table">
              <thead>
                <tr>
                  {[
                    "Mã đơn / Khách",
                    "Loại phòng / Phòng gán",
                    "Nhận – trả",
                    "Tổng tiền",
                    "Trạng thái",
                    "Thao tác",
                  ].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b._id}>
                    <td>
                      <button
                        className="sy-bo-link sy-bo-code"
                        onClick={() => open(b)}
                      >
                        {b.bookingCode}
                      </button>
                      <div>{b.guestInfo?.fullName || "—"}</div>
                      <small>
                        {b.guestInfo?.phone || b.guestInfo?.email || "—"}
                      </small>
                    </td>
                    <td>
                      {b.roomTypeName || "—"} × {b.rooms}
                      <small>
                        {b.assignedRooms?.length
                          ? `${["COMPLETED", "CANCELLED", "NO_SHOW"].includes(b.status) ? "Lịch sử phòng" : "Đã gán"}: ${b.assignedRooms.map((r) => r.roomNumber).join(", ")}`
                          : "Chưa gán phòng"}
                      </small>
                    </td>
                    <td>
                      {date(b.checkIn, tz)}
                      <small>
                        → {date(b.checkOut, tz)} · {b.nights} đêm
                      </small>
                    </td>
                    <td>
                      <strong>{fmt(b.totalAmount)}</strong>
                      <small>
                        {(b.paymentMethods || [])
                          .map((m) => methods[m] || m)
                          .join(", ")}
                      </small>
                    </td>
                    <td>
                      <div className="sy-bo-badges">
                        {badge(b.status)}
                        {badge(b.paymentStatus)}
                      </div>
                      {b.overdueKind && (
                        <small className="sy-bo-cancel">
                          {overdueLabels[b.overdueKind]}
                        </small>
                      )}
                      {b.latePaymentAt && (
                        <small className="sy-bo-cancel">
                          {b.paymentReconciledAt
                            ? "Đã ghi nhận đối soát"
                            : "Tiền về sau khi đơn kết thúc · cần đối soát"}
                        </small>
                      )}
                    </td>
                    <td>
                      <div className="sy-bo-row-actions">
                        <button className={soft} onClick={() => open(b)}>
                          Chi tiết
                        </button>
                        {b.actions?.cancel && (
                          <button
                            className={soft + " sy-bo-cancel"}
                            onClick={() => open(b, "cancel")}
                          >
                            Hủy đơn
                          </button>
                        )}
                        {b.actions?.cash && (
                          <button className={soft} onClick={() => open(b)}>
                            Thu tiền
                          </button>
                        )}
                        {b.actions?.checkin && (
                          <button
                            className={primary}
                            onClick={() => open(b, "checkin")}
                          >
                            Check-in
                          </button>
                        )}
                        {b.actions?.waitForArrival && (
                          <small>Chờ đến ngày nhận</small>
                        )}
                        {b.actions?.changeRoom && (
                          <button
                            className={soft}
                            onClick={() => open(b, "allocation")}
                          >
                            Gán phòng
                          </button>
                        )}
                        {b.actions?.assign && (
                          <button
                            className={soft}
                            onClick={() => open(b, "allocation")}
                          >
                            Gán phòng
                          </button>
                        )}
                        {b.actions?.checkout && (
                          <button className={primary} onClick={() => open(b)}>
                            Trả phòng
                          </button>
                        )}
                        {(b.actions?.reconcile || b.actions?.noShow) && (
                          <button className={soft} onClick={() => open(b)}>
                            Xử lý quá hạn
                          </button>
                        )}
                        {b.actions?.paymentReview && (
                          <button className={soft} onClick={() => open(b)}>
                            Đối soát tiền
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <footer className="sy-bo-toolbar sy-bo-footer">
          <span>
            {data?.count
              ? `${(page - 1) * filters.size + 1}–${Math.min(page * filters.size, data.count)} / ${data.count} đơn`
              : "0 đơn"}
          </span>
          <div className="sy-bo-actions">
            <select
              className="sy-owner-input"
              aria-label="Số đơn mỗi trang"
              value={filters.size}
              onChange={(e) => update("size", Number(e.target.value))}
            >
              {[10, 20, 50].map((n) => (
                <option key={n} value={n}>
                  {n} / trang
                </option>
              ))}
            </select>
            <button
              className={soft}
              aria-label="Trang trước"
              disabled={loading || page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft size={17} />
            </button>
            <span>
              {page}/{pages}
            </span>
            <button
              className={soft}
              aria-label="Trang sau"
              disabled={loading || page >= pages}
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </footer>
      </section>
      {detailId && (
        <Dialog
          title={
            detail
              ? `${requestedAction === "allocation" ? "Gán phòng" : "Đơn"} ${detail.bookingCode}`
              : requestedAction === "allocation"
                ? "Gán phòng"
                : "Chi tiết đặt phòng"
          }
          wide
          busy={busy}
          error={detailError}
          onClose={close}
        >
          {detailLoading ? (
            <p className="sy-bo-note">Đang xác minh thông tin booking…</p>
          ) : !detail ? (
            <button className={soft} onClick={() => setRevision((v) => v + 1)}>
              Tải lại chi tiết
            </button>
          ) : (
            <div className="sy-bo-detail">
              <div className="sy-bo-detail-top">
                <div>
                  <small>Giá trị đơn</small>
                  <h3>{fmt(detail.totalAmount)}</h3>
                </div>
                <div className="sy-bo-badges">
                  {badge(detail.status)}
                  {badge(detail.paymentStatus)}
                </div>
              </div>
              {requestedAction === "allocation" ? (
                <div className="sy-bo-note">
                  <strong>
                    {detail.roomTypeName} × {detail.rooms} phòng
                  </strong>
                  <p>
                    Kỳ lưu trú: {date(detail.checkIn, detail.timezone)} –{" "}
                    {date(detail.checkOut, detail.timezone)}
                  </p>
                  <p>
                    Phòng đã lưu:{" "}
                    {detail.assignedRooms
                      ?.map((r) => r.roomNumber)
                      .join(", ") || "Chưa gán"}
                  </p>
                  <p>
                    Gán phòng là thao tác độc lập, không xác nhận thanh toán hay
                    Check-in.
                  </p>
                </div>
              ) : (
                <div className="sy-bo-detail-grid">
                  <section>
                    <h4>Thông tin khách lưu trú</h4>
                    <p>
                      <strong>{detail.guestInfo?.fullName || "—"}</strong>
                    </p>
                    <p>{detail.guestInfo?.email || "—"}</p>
                    <p>{detail.guestInfo?.phone || "—"}</p>
                    <p>Ghi chú: {detail.guestInfo?.note || "Không có"}</p>
                  </section>
                  <section>
                    <h4>Kỳ lưu trú</h4>
                    <p>
                      {detail.roomTypeName || "—"} × {detail.rooms} phòng
                    </p>
                    <p>
                      Nhận: {date(detail.checkIn, detail.timezone)} · Trả:{" "}
                      {date(detail.checkOut, detail.timezone)}
                    </p>
                    <p>
                      {detail.nights} đêm · {detail.guests?.adults ?? 0} người
                      lớn · {detail.guests?.children ?? 0} trẻ em
                    </p>
                    <p>
                      Đã nhận: {date(detail.checkedInAt, detail.timezone, true)}
                    </p>
                    <p>
                      Đã trả: {date(detail.checkedOutAt, detail.timezone, true)}
                    </p>
                    {detail.reconciledAt && (
                      <p>
                        Đối soát lúc:{" "}
                        {date(detail.reconciledAt, detail.timezone, true)}
                      </p>
                    )}
                  </section>
                  <section>
                    <h4>Chi phí lúc đặt</h4>
                    <p>Giá/đêm bình quân: {fmt(detail.pricePerNight)}</p>
                    <p>Tạm tính: {fmt(detail.subtotal)}</p>
                    <p>
                      Giảm giá: {fmt(detail.discount)}{" "}
                      {detail.couponCode ? `(${detail.couponCode})` : ""}
                    </p>
                    <p>
                      <strong>Tổng: {fmt(detail.totalAmount)}</strong>
                    </p>
                  </section>
                  <section>
                    <h4>Phòng vật lý đã gán</h4>
                    {detail.assignedRooms?.length ? (
                      detail.assignedRooms.map((r) => (
                        <p key={r.roomId}>
                          Phòng <strong>{r.roomNumber}</strong> · Tầng{" "}
                          {r.floor ?? "—"}
                        </p>
                      ))
                    ) : (
                      <p>Chưa có mã phòng cụ thể.</p>
                    )}
                    <p>Phân phòng không trừ Inventory lần thứ hai.</p>
                    {["COMPLETED", "CANCELLED", "NO_SHOW"].includes(
                      detail.status,
                    ) && <p>Đã khóa lịch sử phòng.</p>}
                  </section>
                </div>
              )}
              {detail.cancellationReason && (
                <p className="sy-bo-note">
                  Lý do hủy: {detail.cancellationReason} ·{" "}
                  {date(detail.cancelledAt, detail.timezone, true)}
                </p>
              )}
              {detail.overdueKind && (
                <p className="sy-bo-note">
                  {overdueLabels[detail.overdueKind]}
                </p>
              )}
              {detail.noShowAt && (
                <p className="sy-bo-note">
                  Khách không đến: {detail.noShowReason} ·{" "}
                  {date(detail.noShowAt, detail.timezone, true)}
                </p>
              )}
              {detail.latePaymentAt && (
                <div role="alert" className="sy-bo-note">
                  Tiền đến sau khi đơn kết thúc. Không tự mở lại đơn hoặc hoàn
                  tiền.{" "}
                  {detail.paymentReconciledAt
                    ? `Đã ghi nhận: ${detail.paymentReconciliationNote} · ${date(detail.paymentReconciledAt, detail.timezone, true)}`
                    : "Cần xác minh với cổng thanh toán."}
                </div>
              )}
              {detail.actions?.noShow && (
                <p className="sy-bo-note">
                  Đơn đã hết kỳ nhưng chưa Check-in. Xác minh khách đã ở và trả
                  phòng hoặc không đến. Nếu chưa biết, giữ nguyên đơn.
                </p>
              )}
              {!!detail.roomAssignmentHistory?.length && (
                <section className="sy-bo-assignment-history">
                  <h4>Lịch sử gán / đổi phòng</h4>
                  {detail.roomAssignmentHistory.map((entry, i) => (
                    <div key={i}>
                      <span>{date(entry.at, detail.timezone, true)}</span>
                      <strong>
                        {(entry.from || [])
                          .map((r) => r.roomNumber)
                          .join(", ") || "Chưa gán"}{" "}
                        → {(entry.to || []).map((r) => r.roomNumber).join(", ")}
                      </strong>
                    </div>
                  ))}
                </section>
              )}
              {detail.actions?.waitForArrival && (
                <p className="sy-bo-note">
                  Đã thanh toán. Có thể gán phòng trước; Check-in chỉ mở trong
                  kỳ lưu trú.
                </p>
              )}
              {detail.actions?.cash && !detail.actions?.checkin && (
                <p className="sy-bo-note">
                  Có thể gán phòng trước; cần thu tiền trước khi Check-in.
                </p>
              )}
              {requestedAction !== "allocation" && (
                <>
                  <h4>Lịch sử thanh toán</h4>
                  {detail.payments?.length ? (
                    <div className="sy-bo-payments">
                      {detail.payments.map((p) => (
                        <div key={p._id}>
                          <span>
                            {methods[p.method] || p.method} · {fmt(p.amount)}
                            {p.providerTransactionId && (
                              <small>
                                Mã giao dịch: {p.providerTransactionId}
                              </small>
                            )}
                            {p.providerOrderId && (
                              <small>Mã yêu cầu: {p.providerOrderId}</small>
                            )}
                          </span>
                          {badge(p.status)}
                          <small>
                            {date(
                              p.paidAt || p.createdAt,
                              detail.timezone,
                              true,
                            )}
                          </small>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p>Chưa có giao dịch.</p>
                  )}
                </>
              )}
              {requestedAction !== "checkin" &&
                (detail.actions?.assign || detail.actions?.changeRoom) && (
                  <section className="sy-bo-allocation">
                    <h4>
                      {detail.actions?.changeRoom
                        ? "Cập nhật phòng đã gán"
                        : "Gán phòng vật lý"}{" "}
                      ({selected.length}/{detail.rooms})
                    </h4>
                    <p>
                      Chỉ chọn phòng sẵn sàng đúng loại phòng, không trùng lịch
                      với đơn khác. Khi đổi phòng, bỏ chọn phòng cũ rồi chọn
                      phòng mới.
                    </p>
                    {detail.legacyUnassigned &&
                    !(
                      detail.actions.assign && detail.status === "CHECKED_IN"
                    ) ? (
                      <div className="sy-bo-error">
                        Còn booking đang lưu trú chưa gán phòng. Hãy đối soát và
                        gán bổ sung trước khi nhận khách mới.
                      </div>
                    ) : (
                      <div className="sy-bo-room-grid">
                        {detail.availableRooms.map((r) => (
                          <button
                            key={r._id}
                            type="button"
                            aria-pressed={selected.includes(r._id)}
                            className={`sy-bo-room ${selected.includes(r._id) ? "is-active" : ""}`}
                            disabled={
                              busy ||
                              (!selected.includes(r._id) &&
                                selected.length >= detail.rooms)
                            }
                            onClick={() => {
                              setConfirm("");
                              setSelected((old) =>
                                old.includes(r._id)
                                  ? old.filter((x) => x !== r._id)
                                  : [...old, r._id],
                              );
                            }}
                          >
                            <DoorOpen size={18} />
                            <strong>{r.roomNumber}</strong>
                            <small>Tầng {r.floor ?? "—"}</small>
                            {detail.assignedRooms?.some(
                              (a) => String(a.roomId) === String(r._id),
                            ) && <small>Đang gán cho đơn này</small>}
                          </button>
                        ))}
                      </div>
                    )}
                    {detail.availableRooms.length < detail.rooms && (
                      <p className="sy-bo-error">
                        Không đủ phòng phù hợp, hoặc các phòng đã được gán trùng
                        kỳ.
                      </p>
                    )}
                    {detail.actions.assign &&
                      detail.status === "CHECKED_IN" && (
                        <p>
                          Đối với đơn cũ, xác minh số phòng khách thực tế đang
                          sử dụng trước khi lưu.
                        </p>
                      )}
                    {detail.actions.assign && (
                      <p>
                        Gán phòng không xác nhận khách đã đến và không thay đổi
                        thanh toán.
                      </p>
                    )}
                  </section>
                )}
              {!Object.values(detail.actions || {}).some(Boolean) && (
                <p className="sy-bo-note">
                  Không có thao tác vận hành hợp lệ ở trạng thái và ngày hiện
                  tại. Đơn quá kỳ nhận phòng cần đối soát; hệ thống không tự hủy
                  hoặc hoàn tiền.
                </p>
              )}
              <div className="sy-bo-actions sy-bo-detail-actions">
                {requestedAction !== "allocation" && detail.actions?.cancel && (
                  <button
                    className={soft + " sy-bo-cancel"}
                    disabled={busy}
                    onClick={() => setConfirm("cancel")}
                  >
                    Hủy đơn
                  </button>
                )}
                {requestedAction !== "checkin" &&
                  detail.actions?.changeRoom && (
                    <button
                      className={primary}
                      disabled={
                        busy ||
                        detail.legacyUnassigned ||
                        selected.length !== detail.rooms ||
                        selected.every((id) =>
                          detail.assignedRooms?.some(
                            (r) => String(r.roomId) === id,
                          ),
                        )
                      }
                      onClick={() => setConfirm("changeRoom")}
                    >
                      Lưu thay đổi phòng
                    </button>
                  )}
                {requestedAction !== "allocation" && detail.actions?.cash && (
                  <button
                    className={soft}
                    disabled={busy}
                    onClick={() => setConfirm("cash")}
                  >
                    Thu tiền mặt
                  </button>
                )}
                {requestedAction !== "allocation" &&
                  detail.actions?.checkin && (
                    <button
                      className={primary}
                      disabled={busy}
                      onClick={() => setConfirm("checkin")}
                    >
                      Check-in
                    </button>
                  )}
                {requestedAction !== "checkin" && detail.actions?.assign && (
                  <button
                    className={primary}
                    disabled={
                      busy ||
                      selected.length !== detail.rooms ||
                      (detail.legacyUnassigned &&
                        detail.status !== "CHECKED_IN")
                    }
                    onClick={() => setConfirm("assign")}
                  >
                    Lưu gán phòng
                  </button>
                )}
                {requestedAction !== "allocation" &&
                  detail.actions?.reconcile && (
                    <button
                      className={soft}
                      disabled={busy}
                      onClick={() => setConfirm("reconcile")}
                    >
                      Xác nhận đã lưu trú và trả phòng
                    </button>
                  )}
                {requestedAction !== "allocation" && detail.actions?.noShow && (
                  <button
                    className={soft + " sy-bo-cancel"}
                    disabled={busy}
                    onClick={() => setConfirm("noShow")}
                  >
                    Xác nhận khách không đến
                  </button>
                )}
                {requestedAction !== "allocation" &&
                  detail.actions?.paymentReview && (
                    <button
                      className={soft}
                      disabled={busy}
                      onClick={() => setConfirm("paymentReview")}
                    >
                      Ghi nhận đối soát tiền
                    </button>
                  )}
                {requestedAction !== "allocation" &&
                  detail.actions?.checkout && (
                    <button
                      className={primary}
                      disabled={busy}
                      onClick={() => setConfirm("checkout")}
                    >
                      Check-out
                    </button>
                  )}
              </div>
              {confirm && (
                <div className="sy-bo-confirm">
                  <strong>{actionText[confirm]}?</strong>
                  <p>
                    {["assign", "changeRoom"].includes(confirm)
                      ? `Số phòng đã chọn: ${selected.length}. Vui lòng đối chiếu phòng thực tế.`
                      : confirm === "checkin"
                        ? `Xác nhận khách đã đến nhận phòng ${detail.assignedRooms?.map((r) => r.roomNumber).join(", ")}.`
                        : confirm === "noShow"
                          ? "Chỉ xác nhận khi chắc chắn khách không đến. Giữ lịch sử phòng, tồn lịch sử và giao dịch; không hoàn tiền tự động."
                          : confirm === "paymentReview"
                            ? "Ghi kết quả kiểm tra giao dịch thực tế. Không thay đổi booking hoặc thanh toán, không thực hiện hoàn tiền."
                            : confirm === "reconcile"
                              ? "Chỉ xác nhận nếu đã kiểm tra khách thực sự lưu trú và trả phòng. Không dùng cho khách không đến; không tạo gán phòng hoặc thời gian check-in/out giả."
                              : confirm === "cash"
                                ? "Chỉ xác nhận sau khi đã nhận đủ số tiền thực tế."
                                : confirm === "cancel"
                                  ? "Hủy đơn và hoàn số phòng đã giữ cho các đêm đặt. Nếu tiền chuyển khoản về muộn, phải đối soát riêng."
                                  : "Kết thúc kỳ lưu trú, giải phóng gán phòng vật lý; không sửa giá hoặc tồn phòng lịch sử."}
                  </p>
                  {["cancel", "noShow", "paymentReview"].includes(confirm) && (
                    <label>
                      Lý do / kết quả xác minh (bắt buộc)
                      <textarea
                        className="sy-owner-input"
                        rows={3}
                        maxLength={500}
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        placeholder="Nhập lý do để lưu vào hồ sơ đơn"
                      />
                    </label>
                  )}
                  <div className="sy-bo-actions">
                    <button
                      className={soft}
                      disabled={busy}
                      onClick={() => setConfirm("")}
                    >
                      Quay lại
                    </button>
                    <button
                      className={primary}
                      disabled={
                        busy ||
                        (["cancel", "noShow", "paymentReview"].includes(
                          confirm,
                        ) &&
                          !cancelReason.trim())
                      }
                      onClick={perform}
                    >
                      {busy ? "Đang xử lý…" : "Xác nhận"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </Dialog>
      )}
    </div>
  );
}
