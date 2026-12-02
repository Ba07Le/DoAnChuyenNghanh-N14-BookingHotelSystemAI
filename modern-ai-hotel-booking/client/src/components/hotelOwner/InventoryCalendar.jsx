import { useEffect, useState, useMemo, useRef } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Plus,
  List,
  Loader2,
} from "lucide-react";
import { ownerRequest } from "../../api/ownerApi";

const dateKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fmt = (v) => v.split("-").reverse().join("/");
const money = (v) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(
    v,
  );
const held = (r) => r.totalRooms - r.availableRooms - (r.blockedRooms || 0);
const weekdays = [1, 2, 3, 4, 5, 6, 0];
const labels = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const input =
  "sy-owner-input w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm";
const button =
  "sy-owner-soft rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm";
const primary =
  "sy-owner-primary rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white";
const panel =
  "sy-owner-panel rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";
const err = (e) => e.response?.data?.message || e.message;
function tone(r) {
  return !r
    ? "missing"
    : r.availableRooms === 0
      ? "full"
      : r.availableRooms <= Math.max(2, Math.floor(r.totalRooms * 0.25))
        ? "low"
        : "open";
}
export default function InventoryCalendar({
  hotelId,
  types,
  initialTypeId,
  Dialog,
  onSaved,
  refreshToken,
}) {
  const [typeId, setTypeId] = useState(initialTypeId || types[0]?._id || "");
  const [month, setMonth] = useState(dateKey(new Date()).slice(0, 7));
  const [result, setResult] = useState(null),
    [revision, refresh] = useState(0);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [view, setView] = useState("calendar"),
    [page, setPage] = useState(1),
    [size, setSize] = useState(10);
  const [selected, setSelected] = useState(""),
    [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false),
    [saveError, setSaveError] = useState(""),
    [notice, setNotice] = useState("");
  const lock = useRef(false);
  const activeType = types.find((t) => t._id === typeId) || types[0];
  const id = activeType?._id;
  const stopped =
    activeType?.status !== "ACTIVE" ||
    (result?.key === `${hotelId}/${id}/${month}/${revision}` &&
      result?.typeStatus === "INACTIVE");
  const requestKey = `${hotelId}/${id}/${month}/${revision}`;
  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError("");
    ownerRequest(
      "get",
      `/hotels/${hotelId}/inventory?month=${month}&roomTypeId=${encodeURIComponent(id)}`,
    )
      .then((data) => {
        if (active) setResult({ ...data, key: requestKey });
      })
      .catch((e) => {
        if (active) setError(err(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hotelId, id, month, revision, requestKey, refreshToken]);
  const ready = result?.key === requestKey && !loading && !error;
  const rows = useMemo(
    () => (result?.key === requestKey ? result.rows : []),
    [result, requestKey],
  );
  const map = useMemo(() => new Map(rows.map((r) => [r.dateKey, r])), [rows]);
  const today = result?.today || dateKey(new Date());
  const [year, m] = month.split("-").map(Number);
  const first = new Date(year, m - 1, 1),
    count = new Date(year, m, 0).getDate();
  const dates = Array.from({ length: count }, (_, i) =>
    dateKey(new Date(year, m - 1, i + 1)),
  );
  const offset = (first.getDay() + 6) % 7;
  const changeMonth = (value) => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return;
    setMonth(value);
    setSelected("");
    setPage(1);
    setNotice("");
  };
  const move = (delta) =>
    changeMonth(dateKey(new Date(year, m - 1 + delta, 1)).slice(0, 7));
  const selectedDay = dates.includes(selected)
    ? selected
    : dates.includes(today)
      ? today
      : dates[0];
  const row = map.get(selectedDay);
  const open = (date, bulk = false) => {
    if (stopped) return;
    setSaveError("");
    setNotice("");
    const start = date < today ? today : date;
    setForm({
      roomTypeId: id,
      from: start,
      to: start,
      price: "",
      blockedRooms: "",
      weekdays: [...weekdays],
      bulk,
    });
  };
  const patch = (key, value) => setForm((old) => ({ ...old, [key]: value }));
  const save = async (e) => {
    e.preventDefault();
    if (lock.current || stopped) return;
    setSaveError("");
    const { bulk, ...payload } = form;
    if (
      payload.from < today ||
      payload.to < payload.from ||
      !payload.weekdays.length
    ) {
      setSaveError("Kiểm tra khoảng ngày và ngày áp dụng.");
      return;
    }
    if (
      (payload.price !== "" &&
        (!Number.isFinite(+payload.price) ||
          +payload.price < 0 ||
          +payload.price > 1e9)) ||
      (payload.blockedRooms !== "" &&
        (!Number.isInteger(+payload.blockedRooms) || +payload.blockedRooms < 0))
    ) {
      setSaveError("Giá và số phòng tạm ngừng bán không hợp lệ.");
      return;
    }
    lock.current = true;
    setSaving(true);
    try {
      const data = await ownerRequest(
        "post",
        `/hotels/${hotelId}/inventory`,
        payload,
      );
      setNotice(`Đã cập nhật ${data.days} ngày.`);
      refresh((v) => v + 1);
      try {
        await onSaved?.();
      } catch {
        setNotice(
          `Đã lưu ${data.days} ngày. Không tải lại được tổng quan; hãy làm mới trang.`,
        );
      }
      setForm(null);
    } catch (e) {
      setSaveError(err(e));
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };
  if (!id)
    return (
      <section className={panel}>
        Hãy tạo loại phòng trước khi thiết lập giá và tồn phòng.
      </section>
    );
  const pageCount = Math.max(1, Math.ceil(dates.length / size));
  const stats = row
    ? [
        ["Tổng số phòng", row.totalRooms],
        ["Đã đặt / giữ chỗ", held(row)],
        ["Tạm ngừng bán", row.blockedRooms || 0],
        [
          "Có thể đặt",
          stopped && selectedDay >= today ? 0 : row.availableRooms,
        ],
      ]
    : [];
  return (
    <section className={`${panel} sy-inventory`}>
      <div className="sy-inv-heading">
        <div>
          <h2>Lịch giá & tồn phòng</h2>
          <p>Chọn loại phòng và ngày để xem hoặc cập nhật giá bán.</p>
        </div>
        <button
          className={primary}
          disabled={saving || !ready || stopped}
          onClick={() => open(selectedDay, true)}
        >
          <Plus size={17} /> Cập nhật hàng loạt
        </button>
      </div>
      <div className="sy-inv-toolbar">
        <label>
          Loại phòng
          <select
            className={input}
            value={id}
            onChange={(e) => {
              setTypeId(e.target.value);
              setPage(1);
              setNotice("");
            }}
          >
            {types.map((t) => (
              <option key={t._id} value={t._id}>
                {t.name}
                {t.status === "INACTIVE" ? " (Ngừng bán)" : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tháng / năm
          <div className="sy-inv-month">
            <button
              className={button}
              onClick={() => move(-1)}
              aria-label="Tháng trước"
            >
              <ChevronLeft size={17} />
            </button>
            <input
              aria-label="Tháng và năm"
              type="month"
              className={input}
              value={month}
              onChange={(e) => changeMonth(e.target.value)}
            />
            <button
              className={button}
              onClick={() => move(1)}
              aria-label="Tháng sau"
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </label>
        <div className="sy-inv-actions">
          <button
            className={button}
            onClick={() => changeMonth(today.slice(0, 7))}
          >
            Hôm nay
          </button>
          <button
            className={button}
            onClick={() => refresh((v) => v + 1)}
            aria-label="Tải lại"
          >
            <RefreshCw size={16} />
          </button>
          <button
            className={button}
            aria-pressed={view === "calendar"}
            onClick={() => setView("calendar")}
          >
            <CalendarDays size={17} /> Lịch
          </button>
          <button
            className={button}
            aria-pressed={view === "table"}
            onClick={() => {
              setView("table");
              setPage(1);
            }}
          >
            <List size={17} /> Bảng
          </button>
        </div>
      </div>
      {stopped && (
        <p className="sy-rt-paused" role="status">
          Loại phòng chưa / ngừng mở bán. Khách không thể đặt từ hôm nay; lịch
          quá khứ vẫn giữ nguyên. Mở bán trong mục Loại phòng để chỉnh giá và
          tồn phòng.
        </p>
      )}
      {notice && (
        <p role="status" className="sy-inv-notice">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="sy-owner-dialog-error">
          {error}
        </p>
      )}
      {!ready ? (
        <div className="sy-inv-loading">
          {!error && (
            <>
              <Loader2 className="animate-spin" size={20} /> Đang tải tồn
              phòng...
            </>
          )}
          {error && (
            <button className={button} onClick={() => refresh((v) => v + 1)}>
              Thử lại
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="sy-inv-summary">
            <div>
              <strong>{fmt(selectedDay)}</strong>
              <small>Ngày đang xem</small>
            </div>
            {stats.map(([label, value]) => (
              <div key={label}>
                <strong>{value}</strong>
                <small>{label}</small>
              </div>
            ))}
            {row ? (
              <div>
                <strong>{money(row.price)}</strong>
                <small>Giá / đêm</small>
              </div>
            ) : (
              <div>
                <strong>
                  {stopped && selectedDay >= today
                    ? "Ngừng bán"
                    : "Chưa thiết lập"}
                </strong>
                <small>Không có bản ghi tồn phòng</small>
              </div>
            )}
          </div>
          {row && (row.pausedRooms || 0) > 0 && (
            <p className="sy-rt-note mb-3">
              Tạm ngừng bán: {row.blockedRooms || 0} phòng (khóa thủ công{" "}
              {(row.blockedRooms || 0) - row.pausedRooms}, do ngừng loại phòng{" "}
              {row.pausedRooms}).
            </p>
          )}
          <div className="sy-inv-legend">
            <span data-tone="open">Còn nhiều</span>
            <span data-tone="low">Còn ít</span>
            <span data-tone="full">Hết phòng</span>
            <span data-tone="missing">Chưa thiết lập</span>
            <span data-tone="paused">Ngừng bán</span>
            <small>Ngày quá khứ chỉ xem</small>
          </div>
          {view === "calendar" ? (
            <div className="sy-inv-scroll">
              <div className="sy-inv-grid">
                {labels.map((d) => (
                  <div className="sy-inv-weekday" key={d}>
                    {d}
                  </div>
                ))}
                {Array.from({ length: offset }, (_, i) => (
                  <div key={`blank${i}`} className="sy-inv-blank" />
                ))}
                {dates.map((d) => {
                  const r = map.get(d);
                  return (
                    <button
                      type="button"
                      key={d}
                      data-tone={stopped && d >= today ? "paused" : tone(r)}
                      data-selected={d === selectedDay}
                      className="sy-inv-cell"
                      onClick={() => {
                        setSelected(d);
                        if (d >= today && !stopped) open(d);
                      }}
                      aria-label={`${fmt(d)}, ${stopped && d >= today ? "ngừng bán" : r ? `${r.availableRooms} phòng có thể đặt, ${money(r.price)}` : "chưa thiết lập"}`}
                    >
                      <span className="sy-inv-date">
                        {+d.slice(-2)}
                        {d === today && <small>Hôm nay</small>}
                      </span>
                      {r ? (
                        <>
                          <strong>{money(r.price)}</strong>
                          <span>
                            Có thể đặt:{" "}
                            <b>
                              {stopped && d >= today ? 0 : r.availableRooms}/
                              {r.totalRooms}
                            </b>
                          </span>
                          <small>
                            Giữ {held(r)} · Ngừng {r.blockedRooms || 0}
                          </small>
                        </>
                      ) : (
                        <small>
                          {stopped && d >= today
                            ? "Ngừng bán"
                            : "Chưa thiết lập"}
                        </small>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="sy-owner-table w-full text-sm">
                  <thead>
                    <tr>
                      {[
                        "Ngày",
                        "Tổng số phòng",
                        "Đã đặt / giữ chỗ",
                        "Tạm ngừng bán",
                        "Có thể đặt",
                        "Giá/đêm",
                        "Thao tác",
                      ].map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {dates.slice((page - 1) * size, page * size).map((d) => {
                      const r = map.get(d);
                      return (
                        <tr key={d} onClick={() => setSelected(d)}>
                          <td>{fmt(d)}</td>
                          {r ? (
                            <>
                              <td>{r.totalRooms}</td>
                              <td>{held(r)}</td>
                              <td>{r.blockedRooms || 0}</td>
                              <td>
                                {stopped && d >= today ? 0 : r.availableRooms}
                              </td>
                              <td>{money(r.price)}</td>
                            </>
                          ) : (
                            <td colSpan={5}>
                              {stopped && d >= today
                                ? "Ngừng bán"
                                : "Chưa thiết lập"}
                            </td>
                          )}
                          <td>
                            {d >= today && !stopped ? (
                              <button
                                className={button}
                                onClick={() => open(d)}
                              >
                                {r ? "Sửa" : "Thiết lập"}
                              </button>
                            ) : (
                              "Chỉ xem"
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="sy-inv-pagination">
                <label>
                  Số dòng{" "}
                  <select
                    value={size}
                    onChange={(e) => {
                      setSize(+e.target.value);
                      setPage(1);
                    }}
                  >
                    {[10, 20, 30].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <button
                  className={button}
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Trước
                </button>
                <span>
                  {page}/{pageCount}
                </span>
                <button
                  className={button}
                  disabled={page >= pageCount}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Sau
                </button>
              </div>
            </>
          )}
          <p className="sy-inv-help">
            Có thể đặt = Tổng số phòng − Đã đặt / giữ chỗ − Tạm ngừng bán. Đã
            giữ có thể bao gồm đơn chờ thanh toán. Ngày chưa thiết lập không
            được xem là còn phòng.
          </p>
        </>
      )}
      {form && (
        <Dialog
          title={
            form.bulk
              ? "Cập nhật giá & tồn phòng hàng loạt"
              : `Thiết lập ngày ${fmt(form.from)}`
          }
          wide
          busy={saving}
          error={saveError}
          onClose={() => setForm(null)}
        >
          <form className="sy-inv-form" onSubmit={save}>
            <p className="text-sm text-slate-600">
              {activeType.name} · Giá cơ bản {money(activeType.basePrice)}
            </p>
            {form.bulk && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label>
                    Từ ngày
                    <input
                      className={input}
                      type="date"
                      min={today}
                      required
                      value={form.from}
                      onChange={(e) => patch("from", e.target.value)}
                    />
                  </label>
                  <label>
                    Đến ngày (bao gồm)
                    <input
                      className={input}
                      type="date"
                      min={form.from}
                      required
                      value={form.to}
                      onChange={(e) => patch("to", e.target.value)}
                    />
                  </label>
                </div>
                <div className="sy-inv-days">
                  {weekdays.map((d, i) => (
                    <button
                      type="button"
                      key={d}
                      aria-pressed={form.weekdays.includes(d)}
                      className={button}
                      onClick={() =>
                        patch(
                          "weekdays",
                          form.weekdays.includes(d)
                            ? form.weekdays.filter((x) => x !== d)
                            : [...form.weekdays, d],
                        )
                      }
                    >
                      {labels[i]}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={button}
                    onClick={() => patch("weekdays", [0, 6])}
                  >
                    Cuối tuần
                  </button>
                  <button
                    type="button"
                    className={button}
                    onClick={() => patch("weekdays", [...weekdays])}
                  >
                    Tất cả
                  </button>
                </div>
              </>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                Giá / đêm (VND)
                <input
                  className={input}
                  type="number"
                  min="0"
                  max="1000000000"
                  step="1"
                  placeholder={
                    !form.bulk && map.get(form.from)
                      ? String(map.get(form.from).price)
                      : "Giữ nguyên"
                  }
                  value={form.price}
                  onChange={(e) => patch("price", e.target.value)}
                />
              </label>
              <label>
                Số phòng tạm ngừng bán
                <input
                  className={input}
                  type="number"
                  min="0"
                  step="1"
                  placeholder={
                    !form.bulk && map.get(form.from)
                      ? String(map.get(form.from).blockedRooms || 0)
                      : "Giữ nguyên"
                  }
                  value={form.blockedRooms}
                  onChange={(e) => patch("blockedRooms", e.target.value)}
                />
              </label>
            </div>
            <p className="sy-inv-help">
              Để trống để giữ giá trị cũ; ngày mới dùng giá cơ bản và 0 phòng
              ngừng bán. Nhập 0 để mở khóa toàn bộ số phòng tạm ngừng bán. Hệ
              thống không cho khóa vượt tồn phòng.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className={button}
                disabled={saving}
                onClick={() => setForm(null)}
              >
                Hủy
              </button>
              <button className={primary} disabled={saving}>
                {saving ? "Đang lưu..." : "Lưu thay đổi"}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </section>
  );
}
