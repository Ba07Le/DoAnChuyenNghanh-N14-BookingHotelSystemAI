import { useEffect, useState, useMemo } from "react";
import {
  Activity,
  ArrowUpRight,
  BedDouble,
  Building2,
  CalendarDays,
  CalendarCheck,
  Clock,
  Download,
  DoorOpen,
  Inbox,
  RefreshCw,
  Sparkles,
  Star,
  Wallet,
  AlertCircle,
  MessageSquare,
  Wrench,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { ownerRequest } from "../../../api/ownerApi";
const TZ = "Asia/Ho_Chi_Minh";
const localToday = () =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const shift = (s, n) =>
  new Date(Date.parse(s + "T00:00:00Z") + n * 86400000)
    .toISOString()
    .slice(0, 10);
const money = (n) =>
  n == null
    ? "—"
    : new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: "VND",
        maximumFractionDigits: 0,
      }).format(n);
const number = (n) =>
  n == null
    ? "—"
    : new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(n);
const percent = (n) => (n == null ? "—" : `${number(n)}%`);
const date = (s) =>
  s ? String(s).slice(0, 10).split("-").reverse().join("/") : "—";
const stayDate = (s, tz) =>
  s ? new Date(s).toLocaleDateString("vi-VN", { timeZone: tz || TZ }) : "—";
const stayKey = (s, tz) =>
  s
    ? new Intl.DateTimeFormat("sv-SE", {
        timeZone: tz || TZ,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(s))
    : "";
const statusLabels = {
  PENDING: "Chờ xử lý",
  PENDING_PAYMENT: "Chờ thanh toán",
  CONFIRMED: "Đã xác nhận",
  CHECKED_IN: "Đang lưu trú",
  COMPLETED: "Hoàn tất",
  CANCELLED: "Đã hủy",
  AVAILABLE: "Sẵn sàng",
  OCCUPIED: "Đang lưu trú",
  MAINTENANCE: "Bảo trì",
  INACTIVE: "Ngừng hoạt động",
  APPROVED: "Đã duyệt",
  PENDING_APPROVAL: "Chờ duyệt",
  REJECTED: "Từ chối",
  DRAFT: "Bản nháp",
  SUSPENDED: "Tạm khóa",
  PAID: "Đã thanh toán",
  UNPAID: "Chưa thanh toán",
  REFUNDED: "Đã hoàn tiền",
};
const palette = [
  "#9aaab0",
  "#c49a61",
  "#087e83",
  "#507eaa",
  "#7fb9ad",
  "#d47a7a",
];
const getRange = (p, t) => ({
  from:
    p === "today"
      ? t
      : p === "7"
        ? shift(t, -6)
        : p === "month"
          ? t.slice(0, 7) + "-01"
          : p === "year"
            ? t.slice(0, 4) + "-01-01"
            : shift(t, -29),
  to: t,
});
function Panel({ title, sub, action, children, className = "" }) {
  return (
    <section className={`sy-dash-panel ${className}`}>
      <div className="sy-dash-panel-head">
        <div>
          <h2>{title}</h2>
          {sub && <p>{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
function Empty({ text = "Chưa có dữ liệu trong phạm vi này." }) {
  return (
    <div className="sy-dash-empty">
      <Inbox size={26} />
      <strong>{text}</strong>
    </div>
  );
}
function Action({ children, onClick }) {
  return (
    <button type="button" className="sy-dash-link" onClick={onClick}>
      {children}
      <ArrowUpRight size={15} />
    </button>
  );
}
function AnimatedValue({ value, format = number }) {
  const [display, setDisplay] = useState(value);
  useEffect(() => {
    if (
      value == null ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setDisplay(value);
      return;
    }
    let id;
    const start = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - start) / 450);
      setDisplay(value * (1 - Math.pow(1 - p, 3)));
      if (p < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [value]);
  return <>{format(display)}</>;
}
const delta = (a, b, points = false) => {
  if (a == null || b == null) return "Chưa đủ dữ liệu so sánh";
  if (points)
    return `${a - b > 0 ? "+" : ""}${number(a - b)} điểm % so với kỳ trước`;
  if (!b) return a === 0 ? "Không đổi so với kỳ trước" : "Kỳ trước bằng 0";
  return `${a - b > 0 ? "+" : ""}${number(((a - b) / b) * 100)}% so với kỳ trước`;
};
function KPI({ label, value, format, detail, Icon }) {
  return (
    <article className="sy-dash-kpi">
      <div>
        <span>{label}</span>
        <div className="sy-dash-value">
          <AnimatedValue value={value} format={format} />
        </div>
        <small>{detail}</small>
      </div>
      <span className="sy-dash-icon">
        <Icon size={19} />
      </span>
    </article>
  );
}
function Bars({ rows }) {
  return (
    <div className="sy-dash-bars">
      {rows.map((r) => (
        <div key={r.label}>
          <div>
            <span>{r.label}</span>
            <strong>
              {r.text || (r.value == null ? "—" : percent(r.value))}
            </strong>
          </div>
          <div className="sy-dash-track">
            <i
              style={{
                width: `${Math.min(100, Math.max(0, r.value || 0))}%`,
                background: r.color || "#087e83",
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
function exportReport(d) {
  const safe = (v) => {
    let s = String(v ?? "");
    if (/^[\s]*[=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const metricNames = {
    count: "Số đơn",
    cancelled: "Số đơn hủy",
    cancelRate: "Tỷ lệ hủy (%)",
    bookingValue: "Giá trị đơn không hủy",
    revenue: "Tiền đã thu (không MOCK)",
    heldRate: "Tỷ lệ đặt giữ (%)",
    adr: "ADR ước tính",
    revpar: "RevPAR ước tính",
    inventoryRecords: "Số bản ghi Inventory",
    inventoryExpected: "Bản ghi kỳ vọng theo loại phòng hiện đang bán",
    saleable: "Đêm phòng mở bán có dữ liệu",
    held: "Đêm phòng đã giữ",
    roomNights: "Đêm phòng xác nhận",
    roomValue: "Giá trị phòng gộp ước tính",
  };
  const rows = [
    ["SeeYAHH! Owner Dashboard", d.from, d.to],
    ["Phạm vi (số khách sạn)", d.scopeHotels],
    ["Chỉ số", "Kỳ này", "Kỳ trước"],
    ...Object.keys(d.current).map((k) => [
      metricNames[k] || k,
      d.current[k],
      d.previous[k],
    ]),
    [],
    [
      "Ngày",
      "Tiền thu thành công (không MOCK)",
      "Kỳ trước",
      "Giá trị booking (không hủy)",
      "Số booking",
    ],
    ...d.trend.map((r) => [
      r.date,
      r.current,
      r.previous,
      r.bookingValue,
      r.bookings,
    ]),
    [],
    [
      "Khách sạn",
      "Loại phòng",
      "Số đơn tạo trong kỳ (không hủy)",
      "Đêm phòng xác nhận",
      "Giá trị phòng ước tính",
      "Tỷ lệ đặt giữ (%)",
    ],
    ...d.performance.map((r) => [
      r.hotelName,
      r.name,
      r.bookingCount,
      r.roomNights,
      r.roomValue,
      r.heldRate,
    ]),
  ];
  const url = URL.createObjectURL(
    new Blob(["\ufeff" + rows.map((r) => r.map(safe).join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `SeeYAHH-dashboard-${d.from}-${d.to}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function OwnerDashboard({
  hotelId,
  hotelName,
  hotels,
  refreshToken,
  onNavigate,
  onChanged,
  Dialog,
}) {
  const [scope, setScope] = useState("single"),
    [period, setPeriod] = useState("30"),
    [custom, setCustom] = useState(() => getRange("30", localToday())),
    [applied, setApplied] = useState(custom),
    [revision, setRevision] = useState(0),
    [result, setResult] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [chartMode, setChartMode] = useState("revenue"),
    [detail, setDetail] = useState(null),
    [drill, setDrill] = useState(null),
    [drillResult, setDrillResult] = useState(null),
    [drillError, setDrillError] = useState(""),
    [detailError, setDetailError] = useState(""),
    [detailBusy, setDetailBusy] = useState(false),
    [detailFresh, setDetailFresh] = useState(false),
    [confirmAction, setConfirmAction] = useState("");
  const today = localToday();
  const range = period === "custom" ? applied : getRange(period, today);
  const from = range.from,
    to = range.to;
  const query = useMemo(
    () =>
      new URLSearchParams({
        from,
        to,
        ...(scope === "single" ? { hotelId } : {}),
      }).toString(),
    [from, to, scope, hotelId],
  );
  useEffect(() => {
    let active = true;
    setLoading(true);
    setResult(null);
    setError("");
    ownerRequest("get", `/dashboard?${query}`)
      .then((d) => {
        if (active) setResult({ ...d, requestKey: query });
      })
      .catch((e) => {
        if (active) setError(e.response?.data?.message || e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, revision, refreshToken]);
  const d = result?.requestKey === query ? result : null,
    c = d?.current,
    p = d?.previous;
  const customValid =
    custom.from &&
    custom.to &&
    custom.from <= custom.to &&
    custom.to <= today &&
    (Date.parse(custom.to) - Date.parse(custom.from)) / 86400000 <= 365;
  const go = (tab, opts = {}) => onNavigate(tab, opts);
  const openDrill = (mode, status = "") => {
    setDrillResult(null);
    setDrillError("");
    setDrill({ mode, status, page: 1 });
  };
  const bookingClick = (b) => {
    setDetail(b);
    setDetailFresh(false);
    setDetailError("");
    setConfirmAction("");
  };
  const detailId = detail?._id;
  useEffect(() => {
    if (!drill) return;
    let active = true;
    setDrillResult(null);
    setDrillError("");
    const q = new URLSearchParams(query);
    q.set("mode", drill.mode);
    q.set("page", String(drill.page));
    if (drill.status) q.set("status", drill.status);
    ownerRequest("get", `/dashboard/bookings?${q}`)
      .then((r) => {
        if (active) setDrillResult(r);
      })
      .catch((e) => {
        if (active) setDrillError(e.response?.data?.message || e.message);
      });
    return () => {
      active = false;
    };
  }, [drill, query, revision]);
  useEffect(() => {
    if (!detailId) return;
    let active = true;
    setDetailFresh(false);
    setDetailError("");
    const q = new URLSearchParams(query);
    q.set("mode", "exact");
    q.set("bookingId", detailId);
    ownerRequest("get", `/dashboard/bookings?${q}`)
      .then((r) => {
        if (!active) return;
        if (!r.rows.length) throw Error("Không tìm thấy booking.");
        setDetail({
          ...r.rows[0],
          inventoryTimezone: r.inventoryTimezone,
          today: r.today,
        });
        setDetailFresh(true);
      })
      .catch((e) => {
        if (active) setDetailError(e.response?.data?.message || e.message);
      });
    return () => {
      active = false;
    };
  }, [detailId, query, revision]);
  async function performAction(action) {
    if (detailBusy || !detailFresh) return;
    setDetailBusy(true);
    setDetailError("");
    try {
      await ownerRequest(
        "patch",
        `/hotels/${detail.hotelId}/bookings/${detail._id}`,
        { action },
      );
      setConfirmAction("");
      setDetail(null);
      setRevision((v) => v + 1);
      try {
        await onChanged?.();
      } catch {
        /* dashboard refresh is independent */
      }
    } catch (e) {
      setDetailError(e.response?.data?.message || e.message);
    } finally {
      setDetailBusy(false);
    }
  }
  const closeDetail = () => {
    if (!detailBusy) {
      setDetail(null);
      setConfirmAction("");
    }
  };
  const canCheckIn =
    detail?.status === "CONFIRMED" &&
    detail?.paymentStatus === "PAID" &&
    detail?.today >= stayKey(detail.checkIn, detail.inventoryTimezone) &&
    detail?.today < stayKey(detail.checkOut, detail.inventoryTimezone);
  const canCheckOut =
    detail?.status === "CHECKED_IN" &&
    detail?.paymentStatus === "PAID" &&
    detail?.today >= stayKey(detail.checkOut, detail.inventoryTimezone);
  const actionLabels = {
    cash: "Xác nhận đã thực nhận tiền mặt",
    checkin: "Xác nhận nhận phòng",
    checkout: "Xác nhận trả phòng và hoàn tất",
  };
  const drillTitles = {
    period: "Đặt phòng trong kỳ",
    arrivals: "Dự kiến nhận phòng hôm nay",
    departures: "Dự kiến trả phòng hôm nay",
    staying: "Đơn đang lưu trú",
    unpaid: "Đơn chưa thanh toán",
  };
  const plot = d?.trend || [];
  const statuses = d
    ? Object.entries(d.statusCounts).map(([key, value], i) => ({
        key,
        name: statusLabels[key] || key,
        value,
        color: palette[i % palette.length],
      }))
    : [];
  const roomRows = d
    ? ["AVAILABLE", "MAINTENANCE", "INACTIVE", "OCCUPIED"].map((key, i) => ({
        label: statusLabels[key],
        value: Object.values(d.roomStatus).reduce((s, v) => s + v, 0)
          ? (100 * (d.roomStatus[key] || 0)) /
            Object.values(d.roomStatus).reduce((s, v) => s + v, 0)
          : 0,
        text: `${d.roomStatus[key] || 0} phòng`,
        color: ["#087e83", "#c49a61", "#9aaab0", "#477da5"][i],
      }))
    : [];
  const bookingTable = (rows) =>
    rows.length ? (
      <div className="sy-dash-table-wrap">
        <table className="sy-dash-table">
          <thead>
            <tr>
              {[
                "Mã đơn / Khách",
                "Khách sạn / Loại phòng",
                "Nhận – trả",
                "Tổng tiền",
                "Trạng thái",
                "",
              ].map((t, i) => (
                <th key={i}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b._id}>
                <td>
                  <strong>{b.bookingCode}</strong>
                  <small>{b.guestInfo?.fullName || "—"}</small>
                </td>
                <td>
                  {b.hotelName}
                  <small>
                    {b.roomTypeName || "—"} × {b.rooms}
                  </small>
                </td>
                <td>
                  {stayDate(b.checkIn, d?.inventoryTimezone)} –{" "}
                  {stayDate(b.checkOut, d?.inventoryTimezone)}
                </td>
                <td>{money(b.totalAmount)}</td>
                <td>
                  <span className="sy-dash-pill" data-status={b.status}>
                    {statusLabels[b.status] || b.status}
                  </span>
                  <small>
                    {statusLabels[b.paymentStatus] || b.paymentStatus}
                  </small>
                </td>
                <td>
                  <button
                    className="sy-dash-link"
                    onClick={() => bookingClick(b)}
                  >
                    Chi tiết <ArrowUpRight size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <Empty />
    );
  return (
    <div className="sy-dashboard">
      <section className="sy-dash-hero">
        <div>
          <div className="sy-dash-eyebrow">SEEYAHH! BUSINESS & OPERATIONS</div>
          <h1>Trung tâm điều hành</h1>
          <p>
            {scope === "all"
              ? `Toàn bộ ${hotels.length} khách sạn của tôi`
              : hotelName}{" "}
            · Dữ liệu thực từ hệ thống
          </p>
        </div>
        <button
          className="sy-dash-export"
          disabled={!d || loading}
          onClick={() => exportReport(d)}
        >
          <Download size={17} /> Xuất CSV
        </button>
      </section>
      <section className="sy-dash-filters">
        <label>
          Phạm vi
          <select value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="single">Khách sạn đang chọn</option>
            <option value="all">Toàn bộ khách sạn</option>
          </select>
        </label>
        <label>
          Khoảng thống kê
          <select value={period} onChange={(e) => setPeriod(e.target.value)}>
            {[
              ["today", "Hôm nay"],
              ["7", "7 ngày gần nhất"],
              ["30", "30 ngày gần nhất"],
              ["month", "Tháng này"],
              ["year", "Năm nay"],
              ["custom", "Tùy chỉnh"],
            ].map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        {period === "custom" && (
          <>
            <label>
              Từ ngày
              <input
                type="date"
                value={custom.from}
                max={today}
                onChange={(e) => setCustom({ ...custom, from: e.target.value })}
              />
            </label>
            <label>
              Đến ngày
              <input
                type="date"
                value={custom.to}
                min={custom.from}
                max={today}
                onChange={(e) => setCustom({ ...custom, to: e.target.value })}
              />
            </label>
            <button
              className="sy-dash-primary"
              disabled={!customValid}
              onClick={() => setApplied({ ...custom })}
            >
              Áp dụng
            </button>
          </>
        )}
        <button
          className="sy-dash-refresh"
          aria-label="Làm mới thống kê"
          onClick={() => setRevision((v) => v + 1)}
        >
          <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
        </button>
        <span className="sy-dash-period">
          {date(from)} – {date(to)}
          <small>So sánh cùng số ngày liền trước</small>
        </span>
      </section>
      {error ? (
        <Panel title="Không tải được thống kê">
          <p role="alert">{error}</p>
          <button
            className="sy-dash-primary"
            onClick={() => setRevision((v) => v + 1)}
          >
            Thử lại
          </button>
        </Panel>
      ) : loading || !d ? (
        <div
          className="sy-dash-skeleton"
          role="status"
          aria-label="Đang tải thống kê"
        >
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} />
          ))}
        </div>
      ) : (
        <>
          <div className="sy-dash-kpis">
            <KPI
              label="Tiền đã thu (giao dịch thành công)"
              value={c.revenue}
              format={money}
              detail={delta(c.revenue, p.revenue)}
              Icon={Wallet}
            />
            <KPI
              label="Đơn đặt phòng tạo trong kỳ"
              value={c.count}
              format={(v) => number(Math.round(v))}
              detail={delta(c.count, p.count)}
              Icon={CalendarDays}
            />
            <KPI
              label="Tỷ lệ phòng đã đặt giữ"
              value={c.heldRate}
              format={percent}
              detail={delta(c.heldRate, p.heldRate, true)}
              Icon={BedDouble}
            />
            <KPI
              label="Điểm đánh giá trong kỳ"
              value={d.rating}
              format={(v) => (v == null ? "—" : `${number(v)}/5`)}
              detail={`${d.reviewCount} đánh giá công khai`}
              Icon={Star}
            />
            <KPI
              label="ADR ước tính (giá phòng gộp)"
              value={c.adr}
              format={money}
              detail={delta(c.adr, p.adr)}
              Icon={Activity}
            />
            <KPI
              label="RevPAR ước tính (đủ dữ liệu tồn)"
              value={c.revpar}
              format={money}
              detail={delta(c.revpar, p.revpar)}
              Icon={Activity}
            />
            <KPI
              label="Tỷ lệ hủy đơn tạo trong kỳ"
              value={c.cancelRate}
              format={percent}
              detail={delta(c.cancelRate, p.cancelRate, true)}
              Icon={CalendarCheck}
            />
            <KPI
              label="Giá trị đơn chưa thanh toán (hiện tại)"
              value={d.pending.value}
              format={money}
              detail={`${d.pending.count} đơn đang hoạt động`}
              Icon={Clock}
            />
          </div>
          <div className="sy-dash-note">
            Tỷ lệ đặt giữ tính trên đêm phòng mở bán có dữ liệu Inventory, không
            phải tỷ lệ khách đang ở. ADR/RevPAR là ước tính từ giá phòng trước
            giảm giá của đơn đã xác nhận/đang ở/hoàn tất, phân bổ theo số đêm;
            không phải doanh thu kế toán. Tiền đã thu loại MOCK, mỗi booking
            tính một giao dịch thành công; không phải doanh thu ròng.{" "}
            {c.inventoryRecords}/{c.inventoryExpected} bản ghi tồn theo số loại
            phòng đang bán hiện tại; RevPAR ẩn khi thiếu dữ liệu so với ngưỡng
            này.
          </div>
          <div className="sy-dash-grid sy-dash-chart-grid">
            <Panel
              title="Xu hướng kinh doanh"
              sub="Theo ngày tạo đơn hoặc ngày thanh toán (giờ Việt Nam)"
              action={
                <select
                  className="sy-dash-select"
                  value={chartMode}
                  onChange={(e) => setChartMode(e.target.value)}
                >
                  <option value="revenue">Tiền đã thu</option>
                  <option value="value">Giá trị đơn</option>
                  <option value="count">Số đơn</option>
                </select>
              }
            >
              <div className="sy-dash-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={plot}
                    margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient
                        id="syDashFill"
                        x1="0"
                        x2="0"
                        y1="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#087e83"
                          stopOpacity={0.27}
                        />
                        <stop
                          offset="100%"
                          stopColor="#087e83"
                          stopOpacity={0.02}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 4"
                      vertical={false}
                      stroke="#e0e9e9"
                    />
                    <XAxis
                      dataKey="date"
                      tickFormatter={(v) => date(v).slice(0, 5)}
                      tick={{ fontSize: 11 }}
                      minTickGap={22}
                    />
                    <YAxis
                      width={64}
                      tickFormatter={(v) =>
                        chartMode === "count"
                          ? number(v)
                          : `${number(v / 1e6)}tr`
                      }
                      tick={{ fontSize: 11 }}
                    />
                    <Tooltip
                      labelFormatter={(v) =>
                        `${date(v)} · Kỳ trước ${date(plot.find((x) => x.date === v)?.priorDate)}`
                      }
                      formatter={(v, n) => [
                        chartMode === "count" ? number(v) : money(v),
                        n,
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey={
                        chartMode === "revenue"
                          ? "current"
                          : chartMode === "value"
                            ? "bookingValue"
                            : "bookings"
                      }
                      name="Kỳ này"
                      stroke="#087e83"
                      fill="url(#syDashFill)"
                      strokeWidth={2.5}
                    />
                    {
                      <Area
                        type="monotone"
                        dataKey={
                          chartMode === "revenue"
                            ? "previous"
                            : chartMode === "value"
                              ? "previousBookingValue"
                              : "previousBookings"
                        }
                        name="Kỳ trước (cùng vị trí ngày)"
                        stroke="#c49a61"
                        fill="none"
                        strokeDasharray="5 4"
                        strokeWidth={2}
                      />
                    }
                    <Legend />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel
              title="Trạng thái đặt phòng"
              sub={`${c.count} đơn tạo trong kỳ · trạng thái hiện tại`}
            >
              {c.count ? (
                <div className="sy-dash-donut">
                  <div className="sy-dash-pie">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={statuses.filter((x) => x.value)}
                          dataKey="value"
                          nameKey="name"
                          innerRadius="62%"
                          outerRadius="90%"
                          paddingAngle={2}
                          onClick={(entry) => {
                            const key = entry?.payload?.key || entry?.key;
                            if (key) openDrill("period", key);
                          }}
                        >
                          {statuses
                            .filter((x) => x.value)
                            .map((s) => (
                              <Cell key={s.key} fill={s.color} />
                            ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                    <div>
                      <strong>{c.count}</strong>
                      <small>Booking</small>
                    </div>
                  </div>
                  <div>
                    {statuses.map((s) => (
                      <button
                        key={s.key}
                        className="sy-dash-status"
                        onClick={() => openDrill("period", s.key)}
                      >
                        <i style={{ background: s.color }} />
                        <span>{s.name}</span>
                        <b>{s.value}</b>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <Empty text="Chưa có đơn đặt phòng trong kỳ." />
              )}
            </Panel>
          </div>
          <div className="sy-dash-grid">
            <Panel
              title="Vận hành hôm nay"
              sub={date(d.today)}
              action={
                <Action onClick={() => openDrill("period")}>
                  Xem đơn trong kỳ
                </Action>
              }
            >
              <div className="sy-dash-ops">
                {[
                  ["Dự kiến nhận phòng", d.operations.arrivals, "arrivals"],
                  ["Dự kiến trả phòng", d.operations.departures, "departures"],
                  ["Đang lưu trú (đơn)", d.operations.staying, "staying"],
                ].map(([t, v, s]) => (
                  <button key={t} onClick={() => openDrill(s)}>
                    <small>{t}</small>
                    <strong>{v}</strong>
                  </button>
                ))}
              </div>
              {d.operations.schedule.length ? (
                <div className="sy-dash-schedule">
                  {d.operations.schedule.map((b) => (
                    <button key={b._id} onClick={() => bookingClick(b)}>
                      <span className="sy-dash-icon">
                        <DoorOpen size={17} />
                      </span>
                      <span>
                        <strong>
                          {b.bookingCode} · {b.guestInfo?.fullName || "Khách"}
                        </strong>
                        <small>
                          {b.hotelName} ·{" "}
                          {b.kind === "arrival" ? "Nhận" : "Trả"} phòng ·{" "}
                          {b.time || "Chưa có giờ quy định"}
                        </small>
                      </span>
                      <ArrowUpRight size={15} />
                    </button>
                  ))}
                </div>
              ) : (
                <Empty text="Không có lượt nhận/trả phòng cần xử lý hôm nay." />
              )}
            </Panel>
            <Panel
              title="Tình trạng phòng vật lý"
              sub="Theo trạng thái phòng và gán phòng thực tế"
              action={
                <Action onClick={() => go("rooms")}>Quản lý phòng</Action>
              }
            >
              <Bars rows={roomRows} />
              <div className="sy-dash-note">
                Phòng đang lưu trú được tính từ gán phòng thực tế. Đơn cũ chưa gán không được suy diễn thành phòng đang sử dụng.
              </div>
              <div className="sy-dash-hotel-count">
                <Building2 size={20} />
                <div>
                  <strong>{d.ownedHotels} khách sạn thuộc Owner</strong>
                  <small>
                    {d.scopeHotels} khách sạn trong phạm vi ·{" "}
                    {d.hotelStatuses.APPROVED || 0} đã duyệt (toàn bộ)
                  </small>
                </div>
                <Action onClick={() => go("hotels")}>Xem</Action>
              </div>
              <div className="sy-dash-hotel-statuses">
                {Object.entries(d.hotelStatuses).map(([key, value]) => (
                  <span key={key}>
                    {statusLabels[key] || key}: <b>{value}</b>
                  </span>
                ))}
              </div>
            </Panel>
          </div>
          <div className="sy-dash-grid">
            <Panel
              title="Tỷ lệ phòng đã đặt giữ 7 ngày tới"
              sub="Chỉ tính bản ghi Inventory đã thiết lập"
              action={
                <Action onClick={() => go("inventory")}>Lịch tồn phòng</Action>
              }
            >
              <Bars
                rows={d.forecast.map((r) => ({
                  label: date(r.date),
                  value: r.heldRate,
                  text:
                    r.heldRate == null
                      ? "Chưa đủ dữ liệu"
                      : `${percent(r.heldRate)} · còn ${r.available}/${r.total}`,
                  color:
                    r.heldRate >= 90
                      ? "#d47a7a"
                      : r.heldRate >= 80
                        ? "#c49a61"
                        : "#087e83",
                }))}
              />
            </Panel>
            <Panel
              title="Hiệu suất loại phòng"
              sub="Xếp theo giá trị phòng ước tính trong kỳ"
            >
              <div className="sy-dash-performance">
                {d.performance.length ? (
                  d.performance.map((r) => (
                    <div key={r._id}>
                      <div>
                        <strong>{r.name}</strong>
                        <small>
                          {r.hotelName} · {r.bookingCount} đơn · {r.roomNights}{" "}
                          đêm phòng
                        </small>
                      </div>
                      <div>
                        <strong>{money(r.roomValue)}</strong>
                        <small>Đặt giữ: {percent(r.heldRate)}</small>
                      </div>
                      <div className="sy-dash-track">
                        <i
                          style={{
                            width: `${Math.min(100, r.heldRate || 0)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))
                ) : (
                  <Empty />
                )}
              </div>
            </Panel>
          </div>
          <div className="sy-dash-grid">
            <Panel
              title="Trung tâm cảnh báo"
              sub="Tính tự động từ dữ liệu hiện tại"
            >
              <div className="sy-dash-alerts">
                {d.pending.count > 0 && (
                  <button onClick={() => openDrill("unpaid")}>
                    <Clock size={19} />
                    <span>
                      <strong>{d.pending.count} đơn chưa thanh toán</strong>
                      <small>
                        {money(d.pending.value)} · kiểm tra các đơn đang hoạt
                        động
                      </small>
                    </span>
                  </button>
                )}
                {d.low.length > 0 && (
                  <button
                    onClick={() =>
                      go("inventory", { hotelId: d.low[0].hotelId })
                    }
                  >
                    <AlertCircle size={19} />
                    <span>
                      <strong>
                        {d.low.length === 12 ? "Ít nhất 12" : d.low.length}{" "}
                        ngày/loại phòng còn tối đa 2 phòng
                      </strong>
                      <small>
                        {d.low[0].hotelName} · {d.low[0].roomTypeName} ·{" "}
                        {stayDate(d.low[0].date, d.inventoryTimezone)}
                      </small>
                    </span>
                  </button>
                )}
                {d.roomStatus.MAINTENANCE > 0 && (
                  <button onClick={() => go("rooms")}>
                    <Wrench size={19} />
                    <span>
                      <strong>{d.roomStatus.MAINTENANCE} phòng bảo trì</strong>
                      <small>Kiểm tra danh sách phòng vật lý</small>
                    </span>
                  </button>
                )}
                {d.unanswered > 0 && (
                  <button onClick={() => go("reviews")}>
                    <MessageSquare size={19} />
                    <span>
                      <strong>{d.unanswered} đánh giá chưa phản hồi</strong>
                      <small>Chăm sóc trải nghiệm khách hàng</small>
                    </span>
                  </button>
                )}
                {!d.pending.count &&
                  !d.low.length &&
                  !d.roomStatus.MAINTENANCE &&
                  !d.unanswered && (
                    <Empty text="Không có cảnh báo theo các quy tắc hiện tại." />
                  )}
              </div>
            </Panel>
            <Panel
              title="AI Business Insight"
              sub="Kết quả đã lưu, không gọi AI tự động"
              className="sy-dash-ai"
              action={<Sparkles size={23} />}
            >
              {d.latestInsight ? (
                <>
                  <small>
                    {d.latestInsight.hotelName} · {d.latestInsight.period} ·{" "}
                    {stayDate(d.latestInsight.createdAt, TZ)}
                  </small>
                  <p>{d.latestInsight.insight}</p>
                  {(d.latestInsight.recommendations || [])
                    .slice(0, 3)
                    .map((s, i) => (
                      <p key={i}>• {s}</p>
                    ))}
                  <Action
                    onClick={() =>
                      go("insights", { hotelId: d.latestInsight.hotelId })
                    }
                  >
                    Xem phân tích
                  </Action>
                </>
              ) : (
                <>
                  <p>Chưa có phân tích AI đã lưu trong phạm vi đã chọn.</p>
                  <Action onClick={() => go("insights")}>
                    Tạo phân tích tại mục AI
                  </Action>
                </>
              )}
            </Panel>
          </div>
          <Panel
            title="Thao tác nhanh"
            sub="Chuyển đến nghiệp vụ tương ứng của khách sạn đang chọn"
          >
            <div className="sy-dash-quick">
              {[
                ["Thêm loại phòng", BedDouble, "types", { create: true }],
                ["Cập nhật giá", CalendarDays, "inventory"],
                ["Quản lý booking", CalendarCheck, "bookings"],
                ["Nhận / trả phòng", DoorOpen, "bookings"],
                ["Phản hồi đánh giá", MessageSquare, "reviews"],
                ["Xuất báo cáo", Download, null],
              ].map(([t, Icon, tab, opts]) => (
                <button
                  key={t}
                  onClick={() => (tab ? go(tab, opts) : exportReport(d))}
                >
                  <span className="sy-dash-icon">
                    <Icon size={20} />
                  </span>
                  {t}
                  <ArrowUpRight size={15} />
                </button>
              ))}
            </div>
          </Panel>
          <Panel
            title="Đặt phòng gần đây"
            sub="Tối đa 10 đơn mới nhất được tạo trong kỳ"
            action={
              <Action onClick={() => openDrill("period")}>
                Xem tất cả trong kỳ
              </Action>
            }
          >
            {bookingTable(d.recent)}
          </Panel>
        </>
      )}
      {drill && !detail && (
        <Dialog
          title={`${drillTitles[drill.mode]}${drill.status ? ` · ${statusLabels[drill.status]}` : ""}`}
          wide
          onClose={() => setDrill(null)}
          error={drillError}
        >
          <div className="sy-dash-detail">
            {drillResult ? (
              <>
                {bookingTable(drillResult.rows)}
                <div className="sy-dash-pagination">
                  <span>
                    {drillResult.count} đơn · Trang {drill.page}/
                    {Math.max(1, Math.ceil(drillResult.count / 20))}
                  </span>
                  <button
                    className="sy-dash-primary"
                    disabled={drill.page <= 1}
                    onClick={() =>
                      setDrill((v) => ({ ...v, page: v.page - 1 }))
                    }
                  >
                    Trước
                  </button>
                  <button
                    className="sy-dash-primary"
                    disabled={drill.page * 20 >= drillResult.count}
                    onClick={() =>
                      setDrill((v) => ({ ...v, page: v.page + 1 }))
                    }
                  >
                    Sau
                  </button>
                </div>
              </>
            ) : (
              !drillError && <p role="status">Đang tải đơn đặt phòng…</p>
            )}
          </div>
        </Dialog>
      )}
      {detail && (
        <Dialog
          title={`Đơn ${detail.bookingCode}`}
          onClose={closeDetail}
          busy={detailBusy}
          error={detailError}
        >
          <div className="sy-dash-detail">
            <p>
              <strong>{detail.guestInfo?.fullName || "Khách"}</strong>
            </p>
            <p>
              {detail.hotelName} · {detail.roomTypeName} × {detail.rooms}
            </p>
            <p>
              Nhận:{" "}
              {stayDate(
                detail.checkIn,
                detail.inventoryTimezone || d?.inventoryTimezone,
              )}{" "}
              · Trả:{" "}
              {stayDate(
                detail.checkOut,
                detail.inventoryTimezone || d?.inventoryTimezone,
              )}
            </p>
            <p>
              {statusLabels[detail.status]} ·{" "}
              {statusLabels[detail.paymentStatus]}
            </p>
            <p>
              <strong>{money(detail.totalAmount)}</strong>
            </p>
            {!detailFresh && !detailError && (
              <p>Đang xác minh trạng thái mới nhất…</p>
            )}
            {detailFresh && (
              <div className="sy-dash-detail-actions">
                {detail.cashPending &&
                  detail.paymentStatus === "UNPAID" &&
                  ["CONFIRMED", "CHECKED_IN"].includes(detail.status) && (
                    <button
                      disabled={detailBusy}
                      className="sy-dash-primary"
                      onClick={() => setConfirmAction("cash")}
                    >
                      Thu tiền mặt
                    </button>
                  )}
                {canCheckIn && (
                  <button
                    disabled={detailBusy}
                    className="sy-dash-primary"
                    onClick={() => { const target = detail; closeDetail(); go("bookings", { hotelId: target.hotelId, search: target.bookingCode }); }}
                  >
                    Giao phòng & check-in
                  </button>
                )}
                {canCheckOut && (
                  <button
                    disabled={detailBusy}
                    className="sy-dash-primary"
                    onClick={() => setConfirmAction("checkout")}
                  >
                    Check-out
                  </button>
                )}
              </div>
            )}
            {confirmAction && (
              <div className="sy-dash-note">
                <p>{actionLabels[confirmAction]}?</p>
                <div className="sy-dash-detail-actions">
                  <button
                    className="sy-dash-primary"
                    disabled={detailBusy}
                    onClick={() => performAction(confirmAction)}
                  >
                    {detailBusy ? "Đang xử lý…" : "Xác nhận"}
                  </button>
                  <button
                    className="sy-dash-link"
                    disabled={detailBusy}
                    onClick={() => setConfirmAction("")}
                  >
                    Hủy
                  </button>
                </div>
              </div>
            )}
            <button
              className="sy-dash-link"
              disabled={detailBusy}
              onClick={() => {
                setDetail(null);
                setDrill(null);
                go("bookings", {
                  hotelId: detail.hotelId,
                  search: detail.bookingCode,
                });
              }}
            >
              Mở mục quản lý đặt phòng <ArrowUpRight size={14} />
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
