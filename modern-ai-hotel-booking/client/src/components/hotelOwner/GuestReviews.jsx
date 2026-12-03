import { useEffect, useState } from "react";
import {
  Star,
  MessageCircle,
  CheckCircle2,
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
  Download,
  ArrowUpRight,
} from "lucide-react";
import { ownerRequest } from "../../api/ownerApi";
import { REVIEW_CRITERIA } from "../../utils/reviewCriteria";
import { getImageUrl } from "../../utils/imageUrl";
const date = (v) =>
  v
    ? new Date(v).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
    : "—";
const message = (e) =>
  e.response?.data?.message ||
  "Không thể tải hoặc lưu dữ liệu. Vui lòng thử lại.";
const score = (v) => Number(v).toFixed(1);
const time = (v) =>
  v
    ? new Date(v).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
    : "—";
function csv(items) {
  const cell = (v) =>
    '"' +
    String(v ?? "")
      .replace(/^[\s]*[=+\-@\t\r]/, "'$&")
      .replace(/"/g, '""') +
    '"';
  const rows = [
    [
      "Mã booking",
      "Khách",
      "Ngày",
      "Sao",
      "Tiêu đề",
      "Nhận xét",
      "Phản hồi",
      ...REVIEW_CRITERIA.map((x) => x[1]),
    ],
    ...items.map((r) => [
      r.bookingId?.bookingCode,
      r.userId?.fullName,
      date(r.createdAt),
      r.rating,
      r.title,
      r.comment,
      r.hotelResponse?.content,
      ...REVIEW_CRITERIA.map(([k]) => r.criteria?.[k]),
    ]),
  ];
  const url = URL.createObjectURL(
    new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "seeyahh-reviews.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function GuestReviews({
  hotelId,
  refreshToken,
  Dialog,
  onBooking,
}) {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [version, setVersion] = useState(0);
  const [search, setSearch] = useState(""),
    [rating, setRating] = useState(""),
    [reply, setReply] = useState(""),
    [sort, setSort] = useState("new"),
    [page, setPage] = useState(1),
    [size, setSize] = useState(10);
  const [detail, setDetail] = useState(null),
    [content, setContent] = useState(""),
    [saving, setSaving] = useState(false),
    [saveError, setSaveError] = useState(""),
    [photo, setPhoto] = useState(null),
    [notice, setNotice] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const timer = setTimeout(() => {
      const params = new URLSearchParams({
        search,
        rating,
        reply,
        sort,
        page,
        size,
      });
      ownerRequest("get", `/hotels/${hotelId}/reviews?${params}`)
        .then((v) => {
          if (active) {
            setData(v);
            if (page > Math.max(1, Math.ceil(v.total / size)))
              setPage(Math.max(1, Math.ceil(v.total / size)));
          }
        })
        .catch((e) => {
          if (active) setError(message(e));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [hotelId, refreshToken, version, search, rating, reply, sort, page, size]);
  const update = (setter, v) => {
    setter(v);
    setPage(1);
  };
  const open = (r) => {
    setDetail(r);
    setContent(r.hotelResponse?.content || "");
    setSaveError("");
    setPhoto(null);
  };
  const save = async () => {
    if (saving || !content.trim()) return;
    setSaving(true);
    setSaveError("");
    try {
      await ownerRequest("patch", `/hotels/${hotelId}/reviews/${detail._id}`, {
        content: content.trim(),
      });
      setDetail(null);
      setNotice("Đã lưu phản hồi của khách sạn.");
      setVersion((v) => v + 1);
    } catch (e) {
      setSaveError(message(e));
    } finally {
      setSaving(false);
    }
  };
  const summary = data?.summary,
    total = summary?.count || 0,
    positive =
      (summary?.distribution?.[4] || 0) + (summary?.distribution?.[5] || 0),
    pages = Math.max(1, Math.ceil((data?.total || 0) / size));
  return (
    <div className="sy-gx" aria-busy={loading}>
      <div className="sy-gx-toolbar">
        <div>
          <small>GUEST EXPERIENCE</small>
          <h2>Trải nghiệm khách hàng</h2>
          <p>Điểm đánh giá và phản hồi của khách sạn.</p>
        </div>
        <button onClick={() => setVersion((v) => v + 1)} disabled={loading}>
          <RefreshCw size={16} /> Làm mới
        </button>
      </div>
      {error && (
        <p role="alert" className="sy-gx-error">
          {error}{" "}
          <button onClick={() => setVersion((v) => v + 1)}>Thử lại</button>
        </p>
      )}
      {notice && (
        <p role="status" className="sy-gx-notice">
          {notice}
        </p>
      )}
      {!data && loading ? (
        <div className="sy-gx-panel">Đang tải đánh giá…</div>
      ) : (
        data && (
          <>
            <div className="sy-gx-kpis">
              {[
                [
                  Star,
                  "Điểm trung bình",
                  total ? score(summary.average) + "/5" : "—",
                ],
                [MessageCircle, "Đánh giá công khai", total],
                [
                  CheckCircle2,
                  "Hài lòng (4–5 sao)",
                  total ? Math.round((positive / total) * 100) + "%" : "—",
                ],
                [MessageCircle, "Chưa phản hồi", data.pending],
              ].map(([Icon, label, value], i) => (
                <button
                  key={label}
                  className={"sy-gx-kpi " + (!i ? "sy-gx-dark" : "")}
                  onClick={() => {
                    setSearch("");
                    setRating(i === 2 ? "positive" : "");
                    setReply(i === 3 ? "pending" : "");
                    setPage(1);
                    document
                      .getElementById("sy-gx-list")
                      ?.scrollIntoView({ block: "start", behavior: "smooth" });
                  }}
                  aria-label={
                    label +
                    (i === 3 ? ", lọc chưa phản hồi" : ", xem danh sách")
                  }
                >
                  <span>
                    {label}
                    <Icon size={19} />
                  </span>
                  <strong>{value}</strong>
                </button>
              ))}
            </div>
            <div className="sy-gx-two">
              <section className="sy-gx-panel">
                <h3>Phân bố số sao</h3>
                {[5, 4, 3, 2, 1].map((n) => (
                  <button
                    className="sy-gx-bar"
                    key={n}
                    onClick={() => {
                      setReply("");
                      setSearch("");
                      update(setRating, String(n));
                      document
                        .getElementById("sy-gx-list")
                        ?.scrollIntoView({ block: "start" });
                    }}
                  >
                    <span>{n} ★</span>
                    <i>
                      <b
                        style={{
                          width:
                            (total
                              ? ((summary.distribution[n] || 0) / total) * 100
                              : 0) + "%",
                        }}
                      />
                    </i>
                    <span>{summary.distribution[n] || 0}</span>
                  </button>
                ))}
              </section>
              <section className="sy-gx-panel">
                <h3>Chất lượng theo tiêu chí</h3>
                <p>{summary.criteria?.count || 0} đánh giá có điểm chi tiết</p>
                {REVIEW_CRITERIA.map(([k, label]) => (
                  <div className="sy-gx-bar" key={k}>
                    <span>{label}</span>
                    <i>
                      <b
                        style={{
                          width: ((summary.criteria?.[k] || 0) / 5) * 100 + "%",
                        }}
                      />
                    </i>
                    <span>
                      {summary.criteria?.count
                        ? score(summary.criteria[k])
                        : "—"}
                    </span>
                  </div>
                ))}
              </section>
            </div>
            <section className="sy-gx-panel">
              <h3>Xu hướng đánh giá</h3>
              <p>6 tháng có đánh giá gần nhất · theo ngày tạo nhận xét</p>
              <div className="sy-gx-trend">
                {data.trend.map((t) => (
                  <div key={t._id}>
                    <strong>{score(t.average)}</strong>
                    <div className="sy-gx-column">
                      <i style={{ height: (t.average / 5) * 100 + "%" }} />
                    </div>
                    <span>
                      {t._id.slice(5)}/{t._id.slice(0, 4)}
                    </span>
                    <small>{t.count} đánh giá</small>
                  </div>
                ))}
              </div>
              {!data.trend.length && <p>Chưa có dữ liệu xu hướng.</p>}
            </section>
            <section className="sy-gx-panel" id="sy-gx-list">
              <div className="sy-gx-toolbar">
                <div>
                  <h3>Đánh giá & phản hồi</h3>
                  <p>{data.total} đánh giá phù hợp</p>
                </div>
                <button
                  disabled={loading || !!error || !data.items.length}
                  onClick={() => csv(data.items)}
                >
                  <Download size={16} /> CSV trang này
                </button>
              </div>
              <div className="sy-gx-filters">
                <label>
                  Tìm nội dung
                  <div className="sy-gx-search">
                    <Search size={16} />
                    <input
                      placeholder="Tiêu đề, nhận xét, phản hồi…"
                      value={search}
                      onChange={(e) => update(setSearch, e.target.value)}
                    />
                  </div>
                </label>
                <label>
                  Số sao
                  <select
                    value={rating}
                    onChange={(e) => update(setRating, e.target.value)}
                  >
                    <option value="">Tất cả</option>
                    <option value="positive">4–5 sao</option>
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} sao
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Phản hồi
                  <select
                    value={reply}
                    onChange={(e) => update(setReply, e.target.value)}
                  >
                    <option value="">Tất cả</option>
                    <option value="pending">Chưa phản hồi</option>
                    <option value="answered">Đã phản hồi</option>
                  </select>
                </label>
                <label>
                  Sắp xếp
                  <select
                    value={sort}
                    onChange={(e) => update(setSort, e.target.value)}
                  >
                    <option value="new">Mới nhất</option>
                    <option value="low">Điểm thấp trước</option>
                    <option value="high">Điểm cao trước</option>
                  </select>
                </label>
              </div>
              <button
                className="sy-gx-reset"
                onClick={() => {
                  setSearch("");
                  setRating("");
                  setReply("");
                  setSort("new");
                  setPage(1);
                }}
              >
                Đặt lại bộ lọc
              </button>
              {loading ? (
                <p role="status">Đang tải danh sách…</p>
              ) : (
                !error &&
                data.items.map((r) => (
                  <article key={r._id} className="sy-gx-review">
                    <div className="sy-gx-review-head">
                      <div>
                        <strong>{r.userId?.fullName || "Khách hàng"}</strong>
                        <p>
                          {date(r.createdAt)} ·{" "}
                          {r.bookingId?.roomTypeId?.name || "Kỳ lưu trú"}
                        </p>
                      </div>
                      <div className="sy-gx-stars">
                        {"★".repeat(r.rating)}
                        <span>{"★".repeat(5 - r.rating)}</span> {r.rating}/5
                      </div>
                    </div>
                    <h4>{r.title || "Đánh giá khách hàng"}</h4>
                    <p className="sy-gx-comment">
                      {r.comment || "Không có nhận xét chi tiết."}
                    </p>
                    {r.hotelResponse?.content && (
                      <div className="sy-gx-response">
                        <strong>Phản hồi khách sạn</strong>
                        <p>{r.hotelResponse.content}</p>
                      </div>
                    )}
                    <div className="sy-gx-review-head">
                      <small>
                        {r.hotelResponse?.content
                          ? "Đã phản hồi"
                          : "Chưa phản hồi"}{" "}
                        · {r.images?.length || 0} ảnh
                      </small>
                      <button onClick={() => open(r)}>
                        {r.hotelResponse?.content
                          ? "Chi tiết / Sửa phản hồi"
                          : "Chi tiết / Phản hồi"}
                      </button>
                    </div>
                  </article>
                ))
              )}
              {!loading && !error && !data.items.length && (
                <div className="sy-gx-empty">
                  <MessageCircle size={30} />
                  <strong>Không có đánh giá phù hợp</strong>
                  <p>Thay đổi bộ lọc hoặc chờ khách chia sẻ trải nghiệm.</p>
                </div>
              )}
              <div className="sy-gx-toolbar sy-gx-pagination">
                <label>
                  Số dòng{" "}
                  <select
                    value={size}
                    onChange={(e) => update(setSize, Number(e.target.value))}
                  >
                    {[10, 20, 50].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <div>
                  <button
                    aria-label="Trang trước"
                    disabled={loading || page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span>
                    Trang {page}/{pages}
                  </span>
                  <button
                    aria-label="Trang sau"
                    disabled={loading || page >= pages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </section>
          </>
        )
      )}
      {detail && (
        <Dialog
          title="Chi tiết đánh giá"
          wide
          busy={saving}
          error={saveError}
          onClose={() => setDetail(null)}
        >
          <div className="sy-gx sy-gx-detail">
            <h3>
              {detail.title || "Đánh giá khách hàng"} · {detail.rating}/5 ★
            </h3>
            <p>
              {detail.userId?.fullName || "Khách hàng"} ·{" "}
              {date(detail.createdAt)}
            </p>
            <p className="sy-gx-comment">{detail.comment}</p>
            {detail.criteria ? (
              <div className="sy-review-criteria-display">
                {REVIEW_CRITERIA.map(([k, label]) => (
                  <span key={k}>
                    {label} <b>{detail.criteria[k]}/5</b>
                  </span>
                ))}
              </div>
            ) : (
              <p>Đánh giá chưa có điểm từng tiêu chí.</p>
            )}
            {detail.aiAnalysis?.sentiment && (
              <p>Cảm xúc AI: {String(detail.aiAnalysis.sentiment)}</p>
            )}
            {detail.bookingId && (
              <div className="sy-gx-response">
                <strong>Kỳ lưu trú · {detail.bookingId.bookingCode}</strong>
                <p>
                  {date(detail.bookingId.checkIn)} –{" "}
                  {date(detail.bookingId.checkOut)}
                </p>
                <p>
                  Loại phòng: {detail.bookingId.roomTypeId?.name || "—"} · Phòng
                  đã gán:{" "}
                  {detail.bookingId.assignedRooms
                    ?.map((r) => r.roomNumber)
                    .join(", ") || "—"}
                </p>
                <p>
                  Đã nhận: {time(detail.bookingId.checkedInAt)} · Đã trả:{" "}
                  {time(detail.bookingId.checkedOutAt)}
                </p>
                {detail.bookingId.reconciledAt && (
                  <p>Đối soát lưu trú: {time(detail.bookingId.reconciledAt)}</p>
                )}
                <button
                  disabled={saving}
                  onClick={() => onBooking?.(detail.bookingId.bookingCode)}
                >
                  Xem booking <ArrowUpRight size={15} />
                </button>
              </div>
            )}
            {!!detail.images?.length && (
              <div className="sy-gx-images">
                {detail.images.map((v, i) => (
                  <button
                    key={i}
                    onClick={() => setPhoto(photo === i ? null : i)}
                    aria-label={`Xem ảnh ${i + 1}`}
                  >
                    <img src={getImageUrl(v)} alt={`Ảnh đánh giá ${i + 1}`} />
                  </button>
                ))}
              </div>
            )}
            {photo !== null && (
              <img
                className="sy-gx-large"
                src={getImageUrl(detail.images[photo])}
                alt="Ảnh đánh giá phóng lớn"
              />
            )}
            <label>
              Phản hồi công khai
              <textarea
                rows={4}
                maxLength={2000}
                value={content}
                disabled={saving}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Cảm ơn khách hàng và phản hồi cụ thể…"
              />
            </label>
            <small>
              {content.length}/2000 ký tự{" "}
              {detail.hotelResponse?.respondedAt &&
                `· Phản hồi trước: ${date(detail.hotelResponse.respondedAt)}`}
            </small>
            <div className="sy-gx-toolbar">
              <button disabled={saving} onClick={() => setDetail(null)}>
                Đóng
              </button>
              <button
                className="sy-gx-primary"
                disabled={
                  saving ||
                  !content.trim() ||
                  content.trim() === (detail.hotelResponse?.content || "")
                }
                onClick={save}
              >
                {saving ? "Đang lưu…" : "Lưu phản hồi"}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
