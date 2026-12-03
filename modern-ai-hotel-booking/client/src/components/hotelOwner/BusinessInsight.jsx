import { useEffect, useState, useRef } from "react";
import {
  Sparkles,
  RefreshCw,
  Wallet,
  CalendarDays,
  Star,
  BedDouble,
  ChevronLeft,
  ChevronRight,
  Clock,
  ArrowUpRight,
  Activity,
} from "lucide-react";
import { ownerRequest } from "../../api/ownerApi";
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(
    new Date(),
  );
const shift = (s, n) =>
  new Date(Date.parse(s + "T00:00:00Z") + n * 86400000)
    .toISOString()
    .slice(0, 10);
const preset = (n) => {
  const to = today();
  return { from: shift(to, 1 - n), to };
};
const money = (n) => Number(n || 0).toLocaleString("vi-VN") + " đ";
const score = (n, suffix = "") =>
  n == null
    ? "—"
    : Number(n).toLocaleString("vi-VN", { maximumFractionDigits: 2 }) + suffix;
const fmt = (s) =>
  s
    ? new Date(s).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
    : "—";
const day = (s) => s?.split("-").reverse().join("/");
const focusNames = {
  all: "Tổng hợp",
  revenue: "Doanh thu",
  operations: "Vận hành",
  reviews: "Trải nghiệm khách hàng",
};
const statusNames = {
  PENDING: "Chờ xử lý",
  PENDING_PAYMENT: "Chờ thanh toán",
  CONFIRMED: "Đã xác nhận",
  CHECKED_IN: "Đang lưu trú",
  COMPLETED: "Hoàn tất",
  CANCELLED: "Đã hủy",
  NO_SHOW: "No-show",
};
const errText = (e) =>
  e?.response?.data?.message || "Không tải được dữ liệu. Vui lòng thử lại.";
function Metrics({ s }) {
  return (
    <div className="sy-bi-metrics">
      {[
        [
          "Tiền thu ghi nhận",
          money(s.revenue.collected),
          `${s.revenue.successfulCount} giao dịch thành công`,
          Wallet,
        ],
        [
          "Đơn tạo trong kỳ",
          s.bookings.total,
          `Tỷ lệ hủy: ${score(s.bookings.cancelRate, "%")}`,
          CalendarDays,
        ],
        [
          "Tỷ lệ giữ phòng",
          score(s.inventory.heldRate, "%"),
          `${s.inventory.recordedDays}/${s.inventory.requestedDays} ngày có Inventory`,
          BedDouble,
        ],
        [
          "Điểm đánh giá",
          score(s.reviews.average, "/5"),
          `${s.reviews.count} đánh giá công khai`,
          Star,
        ],
      ].map(([label, value, note, Icon], i) => (
        <div
          className={"sy-bi-card sy-bi-metric " + (!i ? "sy-bi-primary" : "")}
          key={label}
        >
          <div className="sy-bi-line">
            <span>{label}</span>
            <Icon size={19} />
          </div>
          <strong>{value}</strong>
          <small>{note}</small>
        </div>
      ))}
    </div>
  );
}
function Evidence({ s }) {
  return (
    <details className="sy-bi-card sy-bi-evidence">
      <summary>Nguồn số liệu & cách tính</summary>
      <div className="sy-bi-evidence-grid">
        <div>
          <h4>Tiền thu theo Payment</h4>
          <p>
            Kỳ trước: {money(s.revenue.previousCollected)} ·{" "}
            {score(s.revenue.changePercent, "%")}
          </p>
          <p>Đơn hoàn tất: {money(s.revenue.completed)}</p>
          <p>Đơn chưa kết thúc: {money(s.revenue.open)}</p>
          <p>
            No-show: {money(s.revenue.noShow)} · Hủy:{" "}
            {money(s.revenue.cancelled)}
          </p>
          <p>Thiếu ngày thanh toán: {money(s.revenue.undatedAmount)}</p>
          <p>Bản ghi hoàn tiền: {money(s.revenue.refundedAmount)}</p>
        </div>
        <div>
          <h4>Inventory (phòng-đêm)</h4>
          <p>
            Tổng: {s.inventory.totalRoomNights} · Khóa:{" "}
            {s.inventory.blockedRoomNights}
          </p>
          <p>
            Có thể bán: {s.inventory.sellableRoomNights} · Đã giữ:{" "}
            {s.inventory.heldRoomNights}
          </p>
          <p>Dữ liệu lỗi: {s.inventory.invalidRows} bản ghi</p>
          <p>Phòng vật lý hiện tại: {s.current.physicalRooms}</p>
          <h4>Đơn tạo trong kỳ</h4>
          {Object.entries(s.bookings.status).map(([k, v]) => (
            <p key={k}>
              {statusNames[k] || k}: {v}
            </p>
          ))}
        </div>
        <div>
          <h4>Chất lượng dịch vụ</h4>
          {s.reviews.criteria.map((x) => (
            <p key={x.key}>
              {x.label}: {score(x.average, "/5")} ({x.count} lượt)
            </p>
          ))}
          <p>Chưa phản hồi trong kỳ: {s.reviews.unanswered}</p>
        </div>
      </div>
      <div className="sy-bi-notes">
        {s.limitations.map((x) => (
          <p key={x}>{x}</p>
        ))}
      </div>
    </details>
  );
}
export default function BusinessInsight({
  hotelId,
  hotelName,
  refreshToken,
  onNavigate,
}) {
  const [range, setRange] = useState(() => preset(30)),
    [draft, setDraft] = useState(() => preset(30)),
    [choice, setChoice] = useState(30),
    [custom, setCustom] = useState(false),
    [focus, setFocus] = useState("all"),
    [snapshot, setSnapshot] = useState(null),
    [history, setHistory] = useState({ items: [], total: 0, size: 10 }),
    [page, setPage] = useState(1),
    [selected, setSelected] = useState(null),
    [view, setView] = useState("current"),
    [loading, setLoading] = useState(true),
    [historyLoading, setHistoryLoading] = useState(true),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [historyError, setHistoryError] = useState(""),
    [generateError, setGenerateError] = useState(""),
    [reload, setReload] = useState(0);
  const mounted = useRef(true),
    generation = useRef(false),
    firstReport = useRef(true),
    reportRef = useRef(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setSnapshot(null);
    ownerRequest(
      "get",
      `/hotels/${hotelId}/insights/preview?${new URLSearchParams(range)}`,
    )
      .then((s) => {
        if (active) setSnapshot(s);
      })
      .catch((e) => {
        if (active) setError(errText(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hotelId, range, refreshToken, reload]);
  useEffect(() => {
    let active = true;
    setHistoryLoading(true);
    setHistoryError("");
    ownerRequest("get", `/hotels/${hotelId}/insights?page=${page}`)
      .then((h) => {
        if (active) {
          setHistory(h);
          if (firstReport.current) {
            firstReport.current = false;
            if (h.items?.length) setSelected(h.items[0]);
          }
        }
      })
      .catch((e) => {
        if (active) setHistoryError(errText(e));
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hotelId, page, reload, refreshToken]);
  async function generate(mode) {
    if (generation.current || loading || !snapshot) return;
    generation.current = true;
    setBusy(mode);
    setGenerateError("");
    try {
      const report = await ownerRequest("post", `/hotels/${hotelId}/insights`, {
        ...range,
        focus,
        mode,
      });
      if (mounted.current) {
        firstReport.current = false;
        setSelected(report);
        setView("current");
        setPage(1);
        setReload((n) => n + 1);
        requestAnimationFrame(() =>
          reportRef.current?.scrollIntoView({
            block: "start",
            behavior: "auto",
          }),
        );
      }
    } catch (e) {
      if (mounted.current) setGenerateError(errText(e));
    } finally {
      generation.current = false;
      if (mounted.current) setBusy("");
    }
  }
  function selectPreset(n) {
    const r = preset(n);
    firstReport.current = false;
    setChoice(n);
    setCustom(false);
    setRange(r);
    setDraft(r);
    setSelected(null);
  }
  const invalid =
    !draft.from ||
    !draft.to ||
    draft.from > draft.to ||
    draft.to > today() ||
    (Date.parse(draft.to) - Date.parse(draft.from)) / 86400000 > 89;
  const report = selected;
  const shown = report?.snapshot;
  return (
    <div className="sy-bi sy-bi-refined">
      <div className="sy-bi-line sy-bi-wrap sy-bi-navigation">
        <div className="sy-bi-tabs">
          <button
            type="button"
            className={"sy-bi-btn " + (view === "current" ? "active" : "")}
            onClick={() => {
              if (view !== "current") setSelected(null);
              setView("current");
            }}
          >
            Phân tích
          </button>
          <button
            type="button"
            className={"sy-bi-btn " + (view === "history" ? "active" : "")}
            disabled={!!busy}
            onClick={() => {
              setView("history");
              setSelected(null);
            }}
          >
            <Clock size={16} /> Lịch sử ({history.total})
          </button>
        </div>
        <button
          type="button"
          className="sy-bi-btn"
          disabled={!!busy}
          onClick={() => setReload((n) => n + 1)}
        >
          <RefreshCw size={15} /> Làm mới
        </button>
      </div>
      {view === "current" ? (
        <>
          <section className="sy-bi-card sy-bi-generate">
            <div className="sy-bi-period">
              <div className="sy-bi-line sy-bi-wrap">
                <div>
                  <h3>Kỳ báo cáo</h3>
                  <p>
                    {day(range.from)} – {day(range.to)}
                  </p>
                </div>
                <div className="sy-bi-tabs">
                  {[7, 30, 90].map((n) => (
                    <button
                      key={n}
                      disabled={!!busy}
                      className={"sy-bi-btn " + (choice === n ? "active" : "")}
                      onClick={() => selectPreset(n)}
                    >
                      {n} ngày
                    </button>
                  ))}
                  <button
                    disabled={!!busy}
                    className={
                      "sy-bi-btn " +
                      (choice === "custom" || custom ? "active" : "")
                    }
                    onClick={() => setCustom((v) => !v)}
                  >
                    Tùy chỉnh
                  </button>
                </div>
              </div>
              {custom && (
                <div className="sy-bi-controls">
                  <label>
                    Từ ngày
                    <input
                      type="date"
                      value={draft.from}
                      max={draft.to}
                      onChange={(e) =>
                        setDraft({ ...draft, from: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    Đến ngày
                    <input
                      type="date"
                      value={draft.to}
                      min={draft.from}
                      max={today()}
                      onChange={(e) =>
                        setDraft({ ...draft, to: e.target.value })
                      }
                    />
                  </label>
                  <button
                    className="sy-bi-btn active"
                    disabled={invalid || !!busy}
                    onClick={() => {
                      setRange({ ...draft });
                      setChoice("custom");
                      setCustom(false);
                      setSelected(null);
                    }}
                  >
                    Áp dụng
                  </button>
                  {invalid && (
                    <small>Chọn tối đa 90 ngày, không vượt hôm nay.</small>
                  )}
                </div>
              )}
            </div>
            <div className="sy-bi-line sy-bi-wrap sy-bi-generate-row">
              <div>
                <h3>Tạo báo cáo</h3>
              </div>
              <label>
                Trọng tâm
                <select
                  disabled={!!busy}
                  value={focus}
                  onChange={(e) => setFocus(e.target.value)}
                >
                  {Object.entries(focusNames).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="sy-bi-tabs">
              <button
                className="sy-bi-btn active"
                disabled={!!busy || loading || !snapshot}
                onClick={() => generate("ai")}
              >
                <Sparkles size={17} />
                {busy === "ai" ? "Đang phân tích AI…" : "Phân tích AI"}
              </button>
              <button
                className="sy-bi-btn"
                disabled={!!busy || loading || !snapshot}
                onClick={() => generate("rules")}
              >
                <Activity size={16} />
                {busy === "rules" ? "Đang tổng hợp…" : "Theo dữ liệu"}
              </button>
            </div>
            {generateError && (
              <p className="sy-bi-error" role="alert">
                {generateError}
              </p>
            )}
            <small className="sy-bi-disclaimer">
              Báo cáo được lưu tự động. AI không tự thay đổi dữ liệu.
            </small>
          </section>
          {loading ? (
            <div className="sy-bi-card sy-bi-skeleton" role="status">
              Đang tổng hợp dữ liệu…
            </div>
          ) : error ? (
            <div className="sy-bi-card sy-bi-error" role="alert">
              {error}
            </div>
          ) : (
            snapshot && (
              <>
                <Metrics s={snapshot} />
                <section className="sy-bi-card sy-bi-monitor">
                  <h3>Cần theo dõi</h3>
                  <div className="sy-bi-actions">
                    {[
                      [
                        "Đơn quá hạn",
                        snapshot.current.overdue,
                        "bookings",
                        "overdue",
                      ],
                      [
                        "Cần đối soát tiền",
                        snapshot.current.reviewCount,
                        "bookings",
                        "paymentReview",
                      ],
                      [
                        "Đơn chưa thanh toán",
                        snapshot.current.unpaidCount,
                        "bookings",
                        "unpaid",
                      ],
                      [
                        "Đang lưu trú",
                        snapshot.current.staying,
                        "bookings",
                        "staying",
                      ],
                    ].map(([label, n, target, mode]) => (
                      <button
                        className="sy-bi-task"
                        key={mode}
                        onClick={() => onNavigate(target, mode)}
                      >
                        <span>{label}</span>
                        <strong>{n}</strong>
                        <ArrowUpRight size={15} />
                      </button>
                    ))}
                  </div>
                </section>
              </>
            )
          )}
        </>
      ) : (
        <section className="sy-bi-card">
          <div className="sy-bi-line">
            <h3>Lịch sử báo cáo</h3>
            <small>{history.total} báo cáo</small>
          </div>
          {historyLoading ? (
            <p>Đang tải lịch sử…</p>
          ) : historyError ? (
            <p role="alert" className="sy-bi-error">
              {historyError}
            </p>
          ) : !history.items.length ? (
            <p className="sy-bi-empty">Chưa có báo cáo đã lưu.</p>
          ) : (
            history.items.map((r) => (
              <button
                key={r._id}
                className={
                  "sy-bi-history " + (report?._id === r._id ? "chosen" : "")
                }
                onClick={() => {
                  setSelected(r);
                  requestAnimationFrame(() =>
                    reportRef.current?.scrollIntoView({
                      block: "start",
                      behavior: "auto",
                    }),
                  );
                }}
              >
                <div>
                  <strong>{r.period}</strong>
                  <small>
                    {fmt(r.createdAt)} · {focusNames[r.focus] || "Tổng hợp"} ·{" "}
                    {r.source === "AI"
                      ? "AI"
                      : r.source === "RULES"
                        ? "Theo dữ liệu"
                        : "Báo cáo cũ"}
                  </small>
                </div>
                <ChevronRight size={18} />
              </button>
            ))
          )}
          <div className="sy-bi-tabs">
            <button
              className="sy-bi-btn"
              disabled={historyLoading || page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft size={16} /> Trước
            </button>
            <span>
              Trang {page}/{Math.max(1, Math.ceil(history.total / 10))}
            </span>
            <button
              className="sy-bi-btn"
              disabled={historyLoading || page * 10 >= history.total}
              onClick={() => setPage((p) => p + 1)}
            >
              Sau <ChevronRight size={16} />
            </button>
          </div>
        </section>
      )}
      {report && (
        <section ref={reportRef} className="sy-bi-card sy-bi-report">
          <div className="sy-bi-line sy-bi-wrap">
            <div>
              <span className="sy-bi-kicker">
                {report.source === "AI"
                  ? "BÁO CÁO AI"
                  : report.source === "RULES"
                    ? "BÁO CÁO THEO QUY TẮC"
                    : "BÁO CÁO PHIÊN BẢN CŨ"}
              </span>
              <h3>{report.period}</h3>
              <p>
                {fmt(report.createdAt)} ·{" "}
                {focusNames[report.focus] || "Tổng hợp"}
              </p>
            </div>
            <button className="sy-bi-btn" onClick={() => setSelected(null)}>
              Đóng báo cáo
            </button>
          </div>
          {!shown && (
            <p className="sy-bi-error">
              Báo cáo cũ không có ảnh chụp số liệu V2. Không dùng để so sánh chỉ
              số mới.
            </p>
          )}
          <h4>Nhận định</h4>
          <p className="sy-bi-prose">{report.insight}</p>
          <h4>Đề xuất hành động</h4>
          {(report.recommendations || []).map((r, i) => (
            <div className="sy-bi-recommend" key={i}>
              <span>{i + 1}</span>
              <p>{r}</p>
            </div>
          ))}
          {shown && (
            <>
              <details className="sy-bi-snapshot">
                <summary>Số liệu tại thời điểm tạo báo cáo</summary>
                <Metrics s={shown} />
                <Evidence s={shown} />
              </details>
            </>
          )}
          <div className="sy-bi-tabs">
            {[
              ["Doanh thu", "revenue"],
              ["Đặt phòng", "bookings"],
              ["Giá & tồn phòng", "inventory"],
              ["Đánh giá", "reviews"],
            ].map(([label, target]) => (
              <button
                key={target}
                className="sy-bi-btn"
                onClick={() => onNavigate(target)}
              >
                {label}
                <ArrowUpRight size={14} />
              </button>
            ))}
          </div>
        </section>
      )}
      {view === "current" && snapshot && !loading && <Evidence s={snapshot} />}
    </div>
  );
}
