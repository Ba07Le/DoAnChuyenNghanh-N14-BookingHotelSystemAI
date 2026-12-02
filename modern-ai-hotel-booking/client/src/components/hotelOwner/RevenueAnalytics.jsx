import { useEffect, useState } from "react";
import {
  Wallet,
  CalendarDays,
  Download,
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  ArrowUpRight,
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
} from "recharts";
import { ownerRequest } from "../../api/ownerApi";
const TZ = "Asia/Ho_Chi_Minh";
const today = () =>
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
  n == null ? "—" : Number(n).toLocaleString("vi-VN") + " ₫";
const day = (s) => (s ? s.split("-").reverse().join("/") : "—");
const date = (v) =>
  v
    ? new Date(v).toLocaleString("vi-VN", {
        timeZone: TZ,
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
const methodNames = {
  CASH: "Tiền mặt",
  SEPAY: "SePay",
  ZALOPAY: "ZaloPay",
  STRIPE: "Stripe",
  MOCK: "Mô phỏng",
};
const paymentNames = {
  SUCCEEDED: "Thành công",
  PENDING: "Chờ xử lý",
  FAILED: "Thất bại",
  REFUNDED: "Đã hoàn tiền",
};
const bookingNames = {
  PENDING: "Chờ xử lý",
  PENDING_PAYMENT: "Chờ thanh toán",
  CONFIRMED: "Đã xác nhận",
  CHECKED_IN: "Đang lưu trú",
  COMPLETED: "Hoàn tất",
  CANCELLED: "Đã hủy",
  NO_SHOW: "Khách không đến",
};
const reviewNames = {
  needed: "Cần đối soát",
  reviewed: "Đã đối soát",
  none: "—",
};
const colors = ["#087e83", "#c49a61", "#315a70", "#8a9f9c", "#cbd5d5"];
const emptyFilters = {
  search: "",
  method: "",
  status: "",
  bookingStatus: "",
  review: "",
  sort: "newest",
  size: 10,
};
const defaultRange = () => ({ from: shift(today(), -29), to: today() });
const soft = "sy-owner-soft sy-rv-btn",
  primary = "sy-owner-primary sy-rv-btn";
const err = (e) =>
  e.response?.data?.message || e.message || "Không thể tải báo cáo.";
const badge = (s, label) => (
  <span className={`sy-rv-badge sy-rv-${String(s).toLowerCase()}`}>
    {label || s || "—"}
  </span>
);
function csvExport(rows, period) {
  const cell = (v) => {
    let s = String(v ?? "");
    if (/^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const values = [
    [
      "Mã đơn",
      "Mã giao dịch nội bộ",
      "Phương thức",
      "Trạng thái giao dịch",
      "Trạng thái đơn",
      "Số tiền VND",
      "Ngày tạo",
      "Ngày thanh toán",
      "Đối soát",
      "Mã cổng thanh toán",
    ],
    ...rows.map((p) => [
      p.bookingCode,
      p._id,
      methodNames[p.method] || p.method,
      paymentNames[p.status] || p.status,
      bookingNames[p.bookingStatus] || p.bookingStatus,
      p.amount,
      date(p.createdAt),
      date(p.paidAt),
      reviewNames[p.reviewState],
      p.providerTransactionId || p.providerOrderId || "",
    ]),
  ];
  const url = URL.createObjectURL(
    new Blob(
      ["\ufeff", values.map((r) => r.map(cell).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `SeeYAHH-revenue-${period.from}-${period.to}-page${period.page}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Filter({ label, value, onChange, options, all = "Tất cả" }) {
  return (
    <label>
      {label}
      <select
        aria-label={label}
        className="sy-owner-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{all}</option>
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
export default function RevenueAnalytics({
  hotelId,
  hotelName,
  Dialog,
  onBooking,
  onPaymentReview,
  refreshToken,
}) {
  const [period, setPeriod] = useState(defaultRange),
    [draft, setDraft] = useState(defaultRange),
    [preset, setPreset] = useState("30"),
    [filters, setFilters] = useState(emptyFilters),
    [page, setPage] = useState(1),
    [revision, setRevision] = useState(0),
    [data, setData] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [dateError, setDateError] = useState(""),
    [detail, setDetail] = useState(null),
    [advanced, setAdvanced] = useState(false),
    [custom, setCustom] = useState(false);
  const showLedger = () =>
    document
      .getElementById("sy-rv-ledger")
      ?.scrollIntoView({
        block: "start",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
  const update = (k, v) => {
    setFilters((f) => ({ ...f, [k]: v }));
    setPage(1);
    setLoading(true);
  };
  const reset = () => {
    setFilters({ ...emptyFilters });
    setPage(1);
    setLoading(true);
  };
  const apply = (r, key) => {
    if (
      !r.from ||
      !r.to ||
      r.from > r.to ||
      r.to > today() ||
      (Date.parse(r.to) - Date.parse(r.from)) / 86400000 > 365
    ) {
      setDateError("Khoảng ngày không hợp lệ (tối đa 366 ngày, đến hôm nay).");
      return;
    }
    setDateError("");
    setPeriod({ ...r });
    setDraft({ ...r });
    setPreset(key);
    setCustom(false);
    setPage(1);
    setData(null);
    setLoading(true);
  };
  const choose = (k) => {
    const t = today();
    apply(
      {
        from: k === "month" ? t.slice(0, 7) + "-01" : shift(t, 1 - Number(k)),
        to: t,
      },
      k,
    );
  };
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const timer = setTimeout(() => {
      const query = new URLSearchParams({ ...period, ...filters, page });
      ownerRequest("get", `/hotels/${hotelId}/revenue?${query}`)
        .then((d) => {
          if (!active) return;
          setData(d);
          const max = Math.max(1, Math.ceil(d.count / d.size));
          if (page > max) setPage(max);
        })
        .catch((e) => {
          if (active) {
            setData(null);
            setError(err(e));
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [hotelId, period, filters, page, revision, refreshToken]);
  const s = data?.summary || {},
    snap = data?.snapshot || {},
    rows = data?.rows || [],
    pages = Math.max(1, Math.ceil((data?.count || 0) / filters.size));
  const methods = (data?.methods || [])
    .filter((m) => m.collected > 0)
    .sort((a, b) => b.collected - a.collected)
    .map((m, i) => ({
      ...m,
      name: methodNames[m._id] || m._id,
      color: colors[i % colors.length],
    }));
  const change =
    s.changePercent == null
      ? "Chưa có cơ sở so sánh"
      : `${s.changePercent >= 0 ? "+" : ""}${s.changePercent.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}% so với kỳ trước`;
  const metrics = [
    [
      "Tiền thu ghi nhận",
      s.collected,
      Wallet,
      `${s.successfulCount ?? "—"} giao dịch thành công`,
    ],
    ["Đơn hoàn tất", s.completed, CheckCircle2, "Khoản thu theo kỳ thanh toán"],
    ["Đơn chưa kết thúc", s.open, Clock, "Bao gồm tiền trả trước"],
    ["No-show đã thu", s.noShow, CalendarDays, "Không mặc định là lợi nhuận"],
    [
      "Đơn đã hủy đã thu",
      s.cancelled,
      AlertCircle,
      "Khoản cần kiểm tra chính sách",
    ],
    [
      "Đơn chưa thanh toán",
      snap.unpaidValue,
      CreditCard,
      `${snap.unpaidCount ?? "—"} đơn đang hiệu lực · toàn bộ thời gian`,
    ],
  ];
  return (
    <div className="sy-rv-root" aria-busy={loading}>
      <section className="sy-owner-panel sy-rv-panel">
        <header className="sy-rv-header">
          <div>
            <p className="sy-owner-kicker">REVENUE & PAYMENT ANALYTICS</p>
            <h2>Phân tích doanh thu & dòng tiền</h2>
            <p>{hotelName} · Múi giờ Việt Nam · VND</p>
          </div>
          <button
            className={soft}
            disabled={loading}
            onClick={() => setRevision((v) => v + 1)}
          >
            <RefreshCw size={16} /> Làm mới
          </button>
        </header>
        <div className="sy-rv-period">
          <div className="sy-rv-presets">
            {[
              ["1", "Hôm nay"],
              ["7", "7 ngày"],
              ["30", "30 ngày"],
              ["month", "Tháng này"],
            ].map(([k, t]) => (
              <button
                key={k}
                className={soft + (preset === k ? " is-active" : "")}
                aria-pressed={preset === k}
                onClick={() => choose(k)}
              >
                {t}
              </button>
            ))}
            <button
              type="button"
              className={
                soft + (custom || preset === "custom" ? " is-active" : "")
              }
              aria-expanded={custom}
              onClick={() => setCustom((v) => !v)}
            >
              Tùy chỉnh
            </button>
          </div>
          {custom && (
            <form
              className="sy-rv-dates"
              onSubmit={(e) => {
                e.preventDefault();
                apply(draft, "custom");
              }}
            >
              <label>
                Từ ngày
                <input
                  className="sy-owner-input"
                  type="date"
                  required
                  value={draft.from}
                  max={today()}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, from: e.target.value }))
                  }
                />
              </label>
              <label>
                Đến ngày
                <input
                  className="sy-owner-input"
                  type="date"
                  required
                  value={draft.to}
                  max={today()}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, to: e.target.value }))
                  }
                />
              </label>
              <button className={primary}>Áp dụng</button>
            </form>
          )}
        </div>
        {dateError && (
          <p role="alert" className="sy-rv-error">
            {dateError}
          </p>
        )}
        <p className="sy-rv-muted">
          Kỳ báo cáo: {day(period.from)} – {day(period.to)}. Tiền thu tính theo
          ngày thanh toán; chưa thu và đối soát tính toàn thời gian.
        </p>
      </section>
      {error && (
        <section role="alert" className="sy-owner-panel sy-rv-error">
          <AlertCircle size={18} /> {error}{" "}
          <button className={soft} onClick={() => setRevision((v) => v + 1)}>
            Thử lại
          </button>
        </section>
      )}
      {loading && !data && (
        <div role="status" className="sy-rv-kpis">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="sy-rv-skeleton" />
          ))}
          <span className="sr-only">Đang tải báo cáo…</span>
        </div>
      )}
      {data && (
        <>
          <div className="sy-rv-kpis">
            {[metrics[0], metrics[1], metrics[5]].map(
              ([label, value, Icon, description], i) => (
                <article
                  className={"sy-rv-kpi" + (i === 0 ? " sy-rv-main" : "")}
                  key={label}
                >
                  <div>
                    <span>{label}</span>
                    <Icon size={20} />
                  </div>
                  <strong>{money(value)}</strong>
                  <small>{description}</small>
                  {i === 0 && <small className="sy-rv-change">{change}</small>}
                </article>
              ),
            )}
          </div>
          <section className="sy-rv-breakdown" aria-label="Phân loại khoản thu">
            {[metrics[2], metrics[3], metrics[4]].map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{money(value)}</strong>
              </div>
            ))}
          </section>
          <div className="sy-rv-charts">
            <section className="sy-owner-panel sy-rv-panel">
              <header className="sy-rv-header">
                <div>
                  <h2>Tiền thu theo ngày</h2>
                  <p>
                    Chỉ giao dịch thành công có ngày thanh toán, không tính
                    MOCK.
                  </p>
                </div>
                <Wallet size={22} />
              </header>
              <div className="sy-rv-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={data.daily}
                    margin={{ top: 12, right: 12, left: 4, bottom: 5 }}
                  >
                    <defs>
                      <linearGradient
                        id="syRevenueFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#087e83"
                          stopOpacity={0.35}
                        />
                        <stop
                          offset="100%"
                          stopColor="#087e83"
                          stopOpacity={0.02}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#e4eded"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="date"
                      tickFormatter={(v) =>
                        v.slice(5).split("-").reverse().join("/")
                      }
                      minTickGap={22}
                      tick={{ fontSize: 11 }}
                    />
                    <YAxis
                      width={57}
                      tickFormatter={(n) =>
                        n >= 1e6
                          ? `${(n / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}tr`
                          : n >= 1000
                            ? `${n / 1000}k`
                            : n
                      }
                      tick={{ fontSize: 10 }}
                    />
                    <Tooltip
                      labelFormatter={day}
                      formatter={(v) => [money(v), "Tiền thu"]}
                    />
                    <Area
                      type="linear"
                      dataKey="collected"
                      stroke="#087e83"
                      strokeWidth={2.5}
                      fill="url(#syRevenueFill)"
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <p className="sy-rv-muted">
                Kỳ trước ({day(data.prevFrom)} – {day(data.prevTo)}):{" "}
                <b>{money(s.previousCollected)}</b>
              </p>
            </section>
            <section className="sy-owner-panel sy-rv-panel">
              <header className="sy-rv-header">
                <div>
                  <h2>Cơ cấu phương thức</h2>
                  <p>Tỷ trọng tiền thu ghi nhận</p>
                </div>
                <CreditCard size={22} />
              </header>
              {methods.length ? (
                <>
                  <div className="sy-rv-donut">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={methods}
                          dataKey="collected"
                          nameKey="name"
                          innerRadius="55%"
                          outerRadius="86%"
                          paddingAngle={2}
                          isAnimationActive={false}
                        >
                          {methods.map((m) => (
                            <Cell key={m._id} fill={m.color} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(v) => money(v)} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="sy-rv-legend">
                    {methods.map((m) => (
                      <button
                        key={m._id}
                        aria-pressed={filters.method === m._id}
                        onClick={() => {
                          update(
                            "method",
                            filters.method === m._id ? "" : m._id,
                          );
                          showLedger();
                        }}
                      >
                        <i style={{ background: m.color }} />
                        <span>{m.name}</span>
                        <b>{money(m.collected)}</b>
                        <small>
                          {s.collected
                            ? ((100 * m.collected) / s.collected).toFixed(1)
                            : 0}
                          %
                        </small>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="sy-rv-empty">
                  Chưa có giao dịch thu tiền trong kỳ.
                </div>
              )}
            </section>
          </div>
          <section className="sy-owner-panel sy-rv-panel">
            <header className="sy-rv-header">
              <div>
                <h2>Kiểm soát thanh toán</h2>
                <p>Giá trị yêu cầu giao dịch, không phải tiền đã thu.</p>
              </div>
              <AlertCircle size={22} />
            </header>
            <div className="sy-rv-health">
              {[
                ["Chờ xử lý", s.pendingAmount, "PENDING"],
                ["Thất bại", s.failedAmount, "FAILED"],
                ["Đã hoàn tiền (bản ghi)", s.refundedAmount, "REFUNDED"],
              ].map(([t, n, k]) => (
                <button
                  key={k}
                  className={soft}
                  onClick={() => {
                    setFilters((f) => ({
                      ...emptyFilters,
                      size: f.size,
                      status: k,
                    }));
                    setPage(1);
                    setLoading(true);
                    showLedger();
                  }}
                >
                  <span>{t}</span>
                  <strong>{money(n)}</strong>
                </button>
              ))}
              <button className={soft} onClick={onPaymentReview}>
                <span>Cần đối soát tiền · toàn thời gian</span>
                <strong>{snap.reviewCount}</strong>
                <small>Mở danh sách booking cần đối soát →</small>
              </button>
            </div>
            <details className="sy-rv-notes">
              <summary>Giải thích các khoản thanh toán</summary>
              <p className="sy-rv-muted">
                Khoản hoàn tiền chỉ phản ánh trạng thái bản ghi hiện tại; schema
                chưa có ngày hoàn tiền. Trạng thái đối soát thuộc về booking,
                không phải từng lần thử thanh toán. Không suy ra lợi nhuận hoặc
                dòng tiền ròng.{" "}
                {s.mockCount > 0
                  ? `Có ${s.mockCount} giao dịch mô phỏng bị loại khỏi tiền thu. `
                  : ""}
                {s.undatedAmount > 0
                  ? `Có ${money(s.undatedAmount)} giao dịch thành công thiếu ngày thanh toán, chưa tính vào tiền thu.`
                  : ""}
              </p>
            </details>
          </section>
        </>
      )}
      <section id="sy-rv-ledger" className="sy-owner-panel sy-rv-panel">
        <header className="sy-rv-header">
          <div>
            <p className="sy-owner-kicker">PAYMENT LEDGER</p>
            <h2>Sổ giao dịch thanh toán</h2>
            <p>
              Phân trang toàn bộ dữ liệu trong kỳ báo cáo, không giới hạn 200
              đơn.
            </p>
          </div>
          <button
            className={soft}
            disabled={loading || !rows.length}
            onClick={() => csvExport(rows, data)}
          >
            <Download size={16} /> CSV trang này
          </button>
        </header>
        <div className="sy-rv-filters">
          <label className="sy-rv-search">
            Tìm giao dịch
            <div>
              <Search size={17} />
              <input
                placeholder="Mã booking, mã giao dịch, tên khách…"
                maxLength={120}
                value={filters.search}
                onChange={(e) => update("search", e.target.value)}
              />
            </div>
          </label>
          <Filter
            label="Phương thức"
            value={filters.method}
            onChange={(v) => update("method", v)}
            options={methodNames}
          />
          <Filter
            label="Giao dịch"
            value={filters.status}
            onChange={(v) => update("status", v)}
            options={paymentNames}
          />
          <button
            type="button"
            className={soft + " sy-rv-more"}
            aria-expanded={advanced}
            onClick={() => setAdvanced((v) => !v)}
          >
            {advanced ? "Thu gọn" : "Lọc nâng cao"}
            {!advanced &&
            (filters.bookingStatus ||
              filters.review ||
              filters.sort !== "newest")
              ? " •"
              : ""}
          </button>
        </div>
        {advanced && (
          <div className="sy-rv-advanced">
            <Filter
              label="Trạng thái đơn"
              value={filters.bookingStatus}
              onChange={(v) => update("bookingStatus", v)}
              options={bookingNames}
            />
            <Filter
              label="Đối soát"
              value={filters.review}
              onChange={(v) => update("review", v)}
              options={{ needed: "Cần đối soát", reviewed: "Đã đối soát" }}
            />
            <label>
              Sắp xếp
              <select
                className="sy-owner-input"
                value={filters.sort}
                onChange={(e) => update("sort", e.target.value)}
              >
                {Object.entries({
                  newest: "Mới nhất",
                  oldest: "Cũ nhất",
                  highest: "Số tiền cao nhất",
                  lowest: "Số tiền thấp nhất",
                }).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        <div className="sy-rv-toolbar">
          <span>
            {loading ? "Đang tải…" : `${data?.count || 0} giao dịch phù hợp`}
          </span>
          <button className={soft} onClick={reset}>
            Đặt lại bộ lọc
          </button>
        </div>
        {!loading && data && !rows.length ? (
          <div className="sy-rv-empty">
            <Search size={24} />
            Không có giao dịch phù hợp trong kỳ. Thử mở rộng khoảng ngày hoặc
            đặt lại bộ lọc.
          </div>
        ) : (
          <div className="sy-rv-table-wrap">
            <table className="sy-rv-table">
              <thead>
                <tr>
                  {[
                    "Booking / khách",
                    "Phương thức",
                    "Giao dịch",
                    "Số tiền",
                    "Ngày ghi nhận",
                    "Đối soát",
                    "Thao tác",
                  ].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p._id}>
                    <td>
                      <button
                        className="sy-rv-link"
                        disabled={loading}
                        onClick={() => setDetail(p)}
                      >
                        {p.bookingCode}
                      </button>
                      <small>{p.guestName || "—"}</small>
                      <small>
                        {bookingNames[p.bookingStatus] || p.bookingStatus}
                      </small>
                    </td>
                    <td>{methodNames[p.method] || p.method}</td>
                    <td>{badge(p.status, paymentNames[p.status])}</td>
                    <td>
                      <b>{money(p.amount)}</b>
                      {p.method === "MOCK" && (
                        <small>Không tính tiền thu</small>
                      )}
                    </td>
                    <td>
                      {date(p.paidAt || p.createdAt)}
                      <small>{p.paidAt ? "Thanh toán" : "Tạo giao dịch"}</small>
                    </td>
                    <td>{badge(p.reviewState, reviewNames[p.reviewState])}</td>
                    <td>
                      <button
                        className={soft}
                        disabled={loading}
                        onClick={() => setDetail(p)}
                      >
                        Chi tiết
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <footer className="sy-rv-toolbar">
          <label>
            Hiển thị{" "}
            <select
              className="sy-owner-input"
              value={filters.size}
              onChange={(e) => update("size", Number(e.target.value))}
            >
              {[10, 20, 50].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>{" "}
            / trang
          </label>
          <div>
            <button
              className={soft}
              aria-label="Trang trước"
              disabled={loading || page <= 1}
              onClick={() => {
                setLoading(true);
                setPage((p) => p - 1);
              }}
            >
              <ChevronLeft size={16} />
            </button>{" "}
            Trang {page}/{pages}{" "}
            <button
              className={soft}
              aria-label="Trang sau"
              disabled={loading || page >= pages}
              onClick={() => {
                setLoading(true);
                setPage((p) => p + 1);
              }}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </footer>
      </section>
      {detail && (
        <Dialog
          title={`Giao dịch · ${detail.bookingCode}`}
          onClose={() => setDetail(null)}
        >
          <div className="sy-rv-detail">
            <div className="sy-rv-detail-hero">
              <span>Số tiền giao dịch</span>
              <strong>{money(detail.amount)}</strong>
              {badge(detail.status, paymentNames[detail.status])}
            </div>
            <dl>
              {[
                ["Mã giao dịch nội bộ", detail._id],
                ["Phương thức", methodNames[detail.method] || detail.method],
                ["Mã yêu cầu", detail.providerOrderId],
                ["Mã giao dịch cổng", detail.providerTransactionId],
                ["Ngày tạo", date(detail.createdAt)],
                ["Ngày thanh toán", date(detail.paidAt)],
                ["Trạng thái booking", bookingNames[detail.bookingStatus]],
                ["Đối soát", reviewNames[detail.reviewState]],
                ["Tiền về muộn", date(detail.latePaymentAt)],
                ["Ngày đối soát", date(detail.paymentReconciledAt)],
                ["Ghi chú đối soát", detail.paymentReconciliationNote],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v || "—"}</dd>
                </div>
              ))}
            </dl>
            <p className="sy-rv-muted">
              Đối soát là nghiệp vụ cấp booking. Chuyển tới đơn để kiểm tra và
              xử lý qua API hiện có; không sửa giao dịch hoặc hoàn tiền tại đây.
            </p>
            <button
              className={primary}
              onClick={() => {
                setDetail(null);
                onBooking(detail.bookingCode);
              }}
            >
              Xem đơn đặt phòng <ArrowUpRight size={16} />
            </button>
          </div>
        </Dialog>
      )}
      <details className="sy-rv-notes">
        <summary>Ghi chú về cách tính doanh thu</summary>
        <p className="sy-rv-muted">
          Báo cáo phản ánh các bản ghi thanh toán hiện tại trong hệ thống, không
          phải sao kê ngân hàng, doanh thu kế toán theo đêm lưu trú hoặc lợi
          nhuận ròng. Một booking có thể có nhiều giao dịch. Tổng quan hiện đếm
          giao dịch thành công đầu tiên của mỗi booking; trang này thống kê tất
          cả bản ghi thành công. Các nhóm hoàn tất, No-show và đã hủy dựa trên
          trạng thái booking hiện tại.
        </p>
      </details>
    </div>
  );
}
