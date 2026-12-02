import { useState, useEffect } from "react";
import { Plus, Search, Pencil, Power, Trash2, Loader2, Star, RefreshCw, TicketPercent, Clock, CheckCircle, Eye } from "lucide-react";
import { useAdminHotels, useAdminHotel, useAdminCoupons, useCreateCoupon, useUpdateCoupon, useSetCouponStatus, useDeleteCoupon } from "../../hooks/useAdmin";
import { QueryBoundary, Pagination, ConfirmModal, Modal, useDebounce, fmtDate, money, errMsg, inputCls } from "../../components/admin/ui";

const TABS = [{ key: "", label: "Tất cả" }, { key: "ACTIVE", label: "Đang hoạt động" }, { key: "INACTIVE", label: "Đã tắt" }, { key: "EXPIRED", label: "Hết hạn" }, { key: "SCHEDULED", label: "Sắp bắt đầu" }, { key: "EXHAUSTED", label: "Hết lượt" }];

// Date -> "YYYY-MM-DD" theo giờ Việt Nam (khớp với cách backend lưu ngày)
const toInputDate = (d) => (d ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(d)) : "");
const today = () => toInputDate(new Date());

const discountText = (c) =>
  c.discountType === "PERCENTAGE" ? `${c.discountValue}%${c.maxDiscount ? ` (tối đa ${money(c.maxDiscount)})` : ""}` : money(c.discountValue);

const EMPTY = { code: "", title: "", description: "", shortDescription: "", badge: "Ưu đãi", terms: [], discountType: "PERCENTAGE", discountValue: "", minBookingAmount: 0, maxDiscount: 0, usageLimit: 0, startDate: today(), endDate: "", featured: false, status: "ACTIVE" };

function Labeled({ label, hint, children, className = "" }) {
  return (
    <label className={`block text-sm font-medium text-slate-700 ${className}`}>{label}
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-1 block text-xs font-normal text-slate-400">{hint}</span>}
    </label>
  );
}

// Optional scope editor: reuses existing paginated admin hotel and detail APIs.
function ScopeEditor({ value, onChange }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [hotelId, setHotelId] = useState("");
  const debounced = useDebounce(search);
  const query = useAdminHotels({ search: debounced, page, limit: 20, sort: "name" });
  const hotel = useAdminHotel(hotelId);
  const hotels = query.data?.data || [];
  const roomTypes = hotel.data?.data?.roomTypes || [];
  const toggle = (key, item) => onChange({ ...value, [key]: value[key].some(x => x.id === item.id) ? value[key].filter(x => x.id !== item.id) : [...value[key], item], dirty: true });
  const clear = (key, restricted) => onChange({ ...value, [restricted]: false, [key]: [], dirty: true });
  return <details className="rounded-xl border border-slate-200 p-3">
    <summary className="cursor-pointer font-semibold text-[#087e83]">Phạm vi áp dụng · {value.restrictHotels ? `${value.hotels.length} khách sạn` : "Mọi khách sạn"} / {value.restrictRooms ? `${value.rooms.length} loại phòng` : "Mọi loại phòng"}</summary>
    <div className="mt-3 space-y-3 text-sm">
      <p className="text-slate-500">Nếu giới hạn cả hai, booking phải thỏa cả khách sạn và loại phòng. Chỉ các phòng còn được bán mới có thể đặt.</p>
      <label className="flex items-center gap-2"><input type="checkbox" checked={value.restrictHotels} onChange={e=>e.target.checked ? onChange({...value,restrictHotels:true,dirty:true}) : clear("hotels","restrictHotels")}/> Giới hạn theo khách sạn</label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={value.restrictRooms} onChange={e=>e.target.checked ? onChange({...value,restrictRooms:true,dirty:true}) : clear("rooms","restrictRooms")}/> Giới hạn theo loại phòng</label>
      {(value.restrictHotels || value.restrictRooms) && <>
        <div className="flex flex-wrap gap-1">{value.hotels.map(x=><button type="button" className="sy-cp-btn" key={x.id} onClick={()=>toggle("hotels",x)}>{x.name} ×</button>)}{value.rooms.map(x=><button type="button" className="sy-cp-btn" key={x.id} onClick={()=>toggle("rooms",x)}>{x.name} ×</button>)}</div>
        <input className={`${inputCls} w-full`} value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}} placeholder="Tìm khách sạn để chọn..."/>
        {query.isError && <p className="text-red-600">Không tải được khách sạn. <button type="button" onClick={()=>query.refetch()}>Thử lại</button></p>}
        {query.isFetching && <p className="text-slate-500">Đang tải khách sạn...</p>}
        {!query.isError && <div className="max-h-40 overflow-auto rounded-lg border border-slate-200 p-2 space-y-2">{hotels.map(h=><div key={h._id} className="flex items-center justify-between gap-2"><span>{h.name}</span><div className="flex gap-1 flex-wrap">{value.restrictHotels && <button type="button" className="sy-cp-btn" aria-pressed={value.hotels.some(x=>x.id===h._id)} onClick={()=>toggle("hotels",{id:h._id,name:h.name})}>{value.hotels.some(x=>x.id===h._id)?"Bỏ chọn":"Chọn"}</button>}{value.restrictRooms && <button type="button" className="sy-cp-btn" onClick={()=>setHotelId(h._id)}>Xem loại phòng</button>}</div></div>)}{!hotels.length && !query.isFetching && <p>Không tìm thấy khách sạn.</p>}</div>}
        <Pagination pagination={query.data?.pagination} onChange={setPage}/>
        {value.restrictRooms && hotelId && <div className="rounded-lg border border-slate-200 p-3 space-y-2"><strong>Loại phòng · {hotel.data?.data?.name || "Khách sạn đã chọn"}</strong>{hotel.isLoading && <p>Đang tải...</p>}{hotel.isError && <p className="text-red-600">Không tải được loại phòng. <button type="button" onClick={()=>hotel.refetch()}>Thử lại</button></p>}{roomTypes.map(r=><label key={r._id} className="flex items-center gap-2"><input type="checkbox" checked={value.rooms.some(x=>x.id===r._id)} onChange={()=>toggle("rooms",{id:r._id,name:r.name})}/>{r.name}</label>)}{hotel.isSuccess && !roomTypes.length && <p>Chưa có loại phòng.</p>}</div>}
      </>}
    </div>
  </details>;
}

function CouponForm({ coupon, onClose }) {
  const editing = !!coupon;
  const create = useCreateCoupon(), update = useUpdateCoupon();
  const [f, setF] = useState(() => editing
    ? { ...EMPTY, ...coupon, startDate: toInputDate(coupon.startDate), endDate: toInputDate(coupon.endDate), status: coupon.status === "ACTIVE" ? "ACTIVE" : "INACTIVE" }
    : { ...EMPTY, startDate: today() });
  const [error, setError] = useState("");
  const [sample, setSample] = useState(2000000);
  const [scope, setScope] = useState(() => ({
    restrictHotels: Boolean(coupon?.applicableHotels?.length), restrictRooms: Boolean(coupon?.applicableRoomTypes?.length),
    hotels: coupon?.scopeHotels || (coupon?.applicableHotels || []).map(id=>({id:String(id),name:String(id)})),
    rooms: coupon?.scopeRoomTypes || (coupon?.applicableRoomTypes || []).map(id=>({id:String(id),name:String(id)})), dirty:false,
  }));
  const set = (patch) => setF((s) => ({ ...s, ...patch }));
  const busy = create.isPending || update.isPending;
  const pct = f.discountType === "PERCENTAGE";

  const submit = async (e) => {
    e.preventDefault(); setError("");
    if ((scope.restrictHotels && !scope.hotels.length) || (scope.restrictRooms && !scope.rooms.length)) { setError("Chọn ít nhất một khách sạn/loại phòng trong phạm vi đã giới hạn, hoặc bỏ giới hạn."); return; }
    const body = {
      title: f.title, description: f.description, shortDescription: f.shortDescription || "", badge: f.badge || "Ưu đãi", terms: (f.terms || []).map(t => t.trim()).filter(Boolean), discountType: f.discountType, discountValue: Number(f.discountValue),
      minBookingAmount: Number(f.minBookingAmount) || 0, maxDiscount: pct ? Number(f.maxDiscount) || 0 : 0, usageLimit: Number(f.usageLimit) || 0,
      startDate: f.startDate, endDate: f.endDate, featured: f.featured, status: f.status,
      ...((!editing || scope.dirty) && { applicableHotels: scope.restrictHotels ? scope.hotels.map(h=>h.id) : [], applicableRoomTypes: scope.restrictRooms ? scope.rooms.map(r=>r.id) : [] }),
    };
    try {
      if (editing) await update.mutateAsync({ id: coupon._id, ...body });
      else await create.mutateAsync({ code: f.code, ...body });
      onClose();
    } catch (err) { setError(errMsg(err)); }
  };

  return (
    <Modal title={editing ? `Sửa mã ${coupon.code}` : "Tạo mã giảm giá"} onClose={busy ? () => {} : onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Labeled label="Mã" hint={editing ? "Không thể đổi mã đã phát hành." : "3–20 ký tự: chữ, số, - hoặc _. Tự viết hoa."}>
            <input value={f.code} onChange={(e) => set({ code: e.target.value.toUpperCase() })} disabled={editing} required maxLength={20} placeholder="SUMMER10" className={`${inputCls} w-full font-mono disabled:bg-slate-50`} />
          </Labeled>
          <Labeled label="Tiêu đề hiển thị">
            <input value={f.title} onChange={(e) => set({ title: e.target.value })} required minLength={3} maxLength={120} placeholder="Ưu đãi mùa hè" className={`${inputCls} w-full`} />
          </Labeled>
        </div>
        <Labeled label="Mô tả"><textarea value={f.description} onChange={(e) => set({ description: e.target.value })} rows={2} maxLength={500} className={`${inputCls} w-full`} /></Labeled>

        <div className="grid gap-4 sm:grid-cols-3">
          <Labeled label="Loại giảm">
            <select value={f.discountType} onChange={(e) => set({ discountType: e.target.value })} className={`${inputCls} w-full`}>
              <option value="PERCENTAGE">Theo phần trăm (%)</option><option value="FIXED">Số tiền cố định (đ)</option>
            </select>
          </Labeled>
          <Labeled label={pct ? "Giảm (%)" : "Giảm (đ)"}>
            <input type="number" value={f.discountValue} onChange={(e) => set({ discountValue: e.target.value })} required min={pct ? 0.01 : 1} step={pct ? "0.01" : "1"} max={pct ? 100 : undefined} className={`${inputCls} w-full`} />
          </Labeled>
          <Labeled label="Giảm tối đa (đ)" hint={pct ? "0 = không giới hạn" : "Chỉ áp dụng với giảm %"}>
            <input type="number" value={pct ? f.maxDiscount : 0} onChange={(e) => set({ maxDiscount: e.target.value })} min={0} disabled={!pct} className={`${inputCls} w-full disabled:bg-slate-50`} />
          </Labeled>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Labeled label="Đơn tối thiểu (đ)" hint="0 = áp dụng mọi đơn"><input type="number" value={f.minBookingAmount} onChange={(e) => set({ minBookingAmount: e.target.value })} min={0} className={`${inputCls} w-full`} /></Labeled>
          <Labeled label="Giới hạn lượt dùng" hint={editing ? `Đã dùng ${coupon.usedCount}. 0 = không giới hạn` : "0 = không giới hạn"}><input type="number" value={f.usageLimit} onChange={(e) => set({ usageLimit: e.target.value })} min={0} className={`${inputCls} w-full`} /></Labeled>
          <Labeled label="Bắt đầu"><input type="date" value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} required max={f.endDate || undefined} className={`${inputCls} w-full`} /></Labeled>
          <Labeled label="Kết thúc"><input type="date" value={f.endDate} onChange={(e) => set({ endDate: e.target.value })} required min={f.startDate || undefined} className={`${inputCls} w-full`} /></Labeled>
        </div>

        <ScopeEditor value={scope} onChange={setScope}/>
        <details className="rounded-xl border border-slate-200 p-3">
          <summary className="cursor-pointer font-semibold text-[#087e83]">Nội dung voucher trên trang Ưu đãi</summary>
          <div className="mt-3 space-y-3">
            <Labeled label="Mô tả ngắn"><input className={`${inputCls} w-full`} value={f.shortDescription || ""} maxLength={200} onChange={e=>set({shortDescription:e.target.value})}/></Labeled>
            <Labeled label="Nhãn ưu đãi"><input className={`${inputCls} w-full`} value={f.badge || ""} maxLength={60} onChange={e=>set({badge:e.target.value})}/></Labeled>
            <Labeled label="Điều khoản" hint="Mỗi dòng một điều khoản, tối đa 12 dòng; điều kiện tự viết không được hệ thống kiểm tra tự động."><textarea className={`${inputCls} w-full`} rows={3} value={(f.terms || []).join("\n")} onChange={e=>set({terms:e.target.value.split("\n")})}/></Labeled>
          </div>
        </details>
        <section className="rounded-xl bg-[#e9f4f2] p-3 text-sm text-[#102d35]">
          <Labeled label="Thử tính ưu đãi (VNĐ)"><input type="number" min="0" value={sample} onChange={e=>setSample(e.target.value)} className={`${inputCls} w-full`}/></Labeled>
          <p className="mt-2">{Number(sample) < Number(f.minBookingAmount) ? "Chưa đạt giá trị đơn tối thiểu" : `Giảm dự kiến: ${money(Math.round(Math.max(0,Math.min(Number(sample)||0, pct ? (Number(sample)||0)*(Number(f.discountValue)||0)/100 : Number(f.discountValue)||0, pct && Number(f.maxDiscount)>0 ? Number(f.maxDiscount) : Infinity))))}`}</p>
          <small>Chỉ mô phỏng số tiền; chưa kiểm tra thời gian, lượt dùng và phạm vi khách sạn.</small>
        </section>
        <div className="flex flex-wrap gap-6 text-sm text-slate-700">
          <label className="flex items-center gap-2"><input className="accent-[#087e83]" type="checkbox" checked={f.status === "ACTIVE"} onChange={(e) => set({ status: e.target.checked ? "ACTIVE" : "INACTIVE" })} />Kích hoạt (nếu còn hiệu lực)</label>
          <label className="flex items-center gap-2"><input className="accent-[#087e83]" type="checkbox" checked={f.featured} onChange={(e) => set({ featured: e.target.checked })} />Ưu tiên hiển thị trên trang chủ</label>
        </div>

        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="rounded-xl border px-4 py-2 text-sm font-semibold text-slate-600">Đóng</button>
          <button type="submit" disabled={busy} className="flex items-center gap-2 rounded-xl bg-[#087e83] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {busy && <Loader2 size={15} className="animate-spin" />}{editing ? "Lưu thay đổi" : "Tạo mã"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

const Usage = ({ c }) => {
  if (!c.usageLimit) return <span>{c.usedCount} lượt</span>;
  const p = Math.min(100, Math.round((c.usedCount / c.usageLimit) * 100));
  return (
    <div className="w-28">
      <p className="text-xs text-slate-500">{c.usedCount}/{c.usageLimit} lượt</p>
      <div className="mt-1 h-1.5 rounded-full bg-slate-100"><div className={`h-full rounded-full ${p >= 100 ? "bg-red-500" : "bg-[#118e91]"}`} style={{ width: `${p}%` }} /></div>
    </div>
  );
};

export default function AdminCoupons() {
  const [f, setF] = useState({ search: "", state: "", page: 1, limit: 10, sort: "newest", discountType: "" });
  const [detail, setDetail] = useState(null);
  const search = useDebounce(f.search);
  const query = useAdminCoupons({ search, state: f.state, page: f.page, limit: f.limit, sort: f.sort, discountType: f.discountType || undefined });
  const toggle = useSetCouponStatus(), remove = useDeleteCoupon();
  const [form, setForm] = useState(null); // { coupon? }
  const [action, setAction] = useState(null); // { type: "toggle" | "delete", coupon }
  const set = (patch) => setF((s) => ({ ...s, ...patch, page: patch.page ?? 1 }));
  const counts = query.data?.stateCounts || {};
  const total = Object.values(counts).reduce((sum,n)=>sum+n,0);
  useEffect(()=>{if(!query.isPlaceholderData && query.data?.pagination && f.page>query.data.pagination.totalPages) setF(v=>({...v,page:query.data.pagination.totalPages}));},[query.data,query.isPlaceholderData,f.page]);
  const stateLabel = c => ({ACTIVE:"Hoạt động",INACTIVE:"Đã tắt",EXPIRED:"Hết hạn",SCHEDULED:"Sắp bắt đầu",EXHAUSTED:"Hết lượt"}[c.state] || c.state);

  return (
    <div className="sy-admin-coupons">
      <div className="sy-cp-banner">
        <div><small>SEEYAHH! ADMIN MANAGEMENT</small><h1>Quản lý mã giảm giá</h1>
          <p className="text-sm text-slate-500">Mã đã có người dùng chỉ được tắt, không xoá, để lịch sử đặt phòng luôn đối chiếu được.</p></div>
        <div className="flex flex-wrap gap-2"><button className="sy-cp-btn" onClick={()=>query.refetch()} disabled={query.isFetching}><RefreshCw size={16}/> Làm mới</button><button onClick={() => setForm({})} className="inline-flex items-center gap-2 rounded-xl bg-[#087e83] px-4 py-2 text-sm font-semibold text-white"><Plus size={16} />Tạo mã</button></div>
      </div>
      <div className="sy-cp-stats">{[{key:"",label:"Tổng mã",n:total,Icon:TicketPercent},{key:"ACTIVE",label:"Đang hoạt động",n:counts.ACTIVE??0,Icon:CheckCircle},{key:"SCHEDULED",label:"Sắp bắt đầu",n:counts.SCHEDULED??0,Icon:Clock},{key:"EXHAUSTED",label:"Hết lượt",n:counts.EXHAUSTED??0,Icon:Power}].map(({key,label,n,Icon},i)=><button key={label} className={`sy-cp-stat ${i===0?"primary":""}`} aria-pressed={f.state===key} onClick={()=>set({state:key,search:"",discountType:""})}><span>{label}<Icon size={18}/></span><strong>{n}</strong><small>Lọc nhanh · Toàn hệ thống</small></button>)}</div>

      <section className="sy-cp-card"><div className="sy-cp-heading"><div><h2>Danh sách ưu đãi</h2><p>{query.data?.pagination?.total ?? 0} mã phù hợp</p></div><label>Hiển thị <select value={f.limit} onChange={e=>set({limit:Number(e.target.value)})}>{[10,20,50].map(n=><option key={n}>{n}</option>)}</select></label></div><div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap rounded-xl bg-white p-1 shadow-sm">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => set({ state: t.key })} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${f.state === t.key ? "bg-[#087e83] text-white" : "text-slate-600"}`}>
              {t.label} <span className={`ml-1 text-xs ${f.state === t.key ? "text-[#d0ebe8]" : "text-slate-400"}`}>{t.key ? counts[t.key] ?? 0 : total}</span>
            </button>
          ))}
        </div>
        <div className="relative min-w-0 flex-1 basis-52"><Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
          <input value={f.search} onChange={(e) => set({ search: e.target.value })} placeholder="Tìm theo mã hoặc tiêu đề" aria-label="Tìm mã giảm giá" className={`${inputCls} w-full pl-9`} /></div>
      </div>

      <div className="sy-cp-filters"><label>Loại giảm<select value={f.discountType} onChange={e=>set({discountType:e.target.value})}><option value="">Tất cả</option><option value="PERCENTAGE">Phần trăm</option><option value="FIXED">Số tiền cố định</option></select></label><label>Sắp xếp<select value={f.sort} onChange={e=>set({sort:e.target.value})}><option value="newest">Mới nhất</option><option value="oldest">Cũ nhất</option><option value="ending">Sắp hết hạn</option><option value="used">Nhiều lượt dùng</option></select></label><button className="sy-cp-btn" onClick={()=>set({search:"",state:"",sort:"newest",discountType:""})}>Đặt lại bộ lọc</button></div>
      <div className="sy-cp-table">
        <QueryBoundary query={query} isEmpty={!query.data?.data?.length} emptyText="Không có mã giảm giá phù hợp." height="h-64">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{["Mã", "Mức giảm", "Điều kiện", "Sử dụng", "Hiệu lực", "Trạng thái", "Thao tác"].map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr></thead>
              <tbody className="divide-y">
                {query.data?.data?.map((c) => (
                  <tr key={c._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="flex items-center gap-1.5 font-mono font-semibold text-slate-900">{c.code}{c.featured && <Star size={13} className="fill-amber-400 text-amber-400" aria-label="Nổi bật" />}</p>
                      <p className="max-w-[200px] truncate text-xs text-slate-400">{c.title}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold">{discountText(c)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500">{c.minBookingAmount ? `Đơn từ ${money(c.minBookingAmount)}` : "Không có mức tối thiểu"}{(c.applicableHotels?.length || c.applicableRoomTypes?.length) ? <p className="text-xs mt-1">Phạm vi riêng</p> : null}</td>
                    <td className="px-4 py-3"><Usage c={c} /></td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-500">{fmtDate(c.startDate)} → {fmtDate(c.endDate)}</td>
                    <td className="px-4 py-3"><div className="flex flex-col items-start gap-1"><span className={`sy-cp-state ${c.state.toLowerCase()}`}>{stateLabel(c)}</span></div></td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button onClick={()=>setDetail(c)} title="Chi tiết" aria-label={`Chi tiết ${c.code}`} className="sy-cp-btn"><Eye size={14}/> Chi tiết</button><button onClick={() => setForm({ coupon: c })} title="Sửa" aria-label={`Sửa ${c.code}`} className="rounded-lg border p-1.5 text-slate-600"><Pencil size={14} /></button>
                        {c.state !== "EXPIRED" && (
                          <button onClick={() => setAction({ type: "toggle", coupon: c })} title={c.status === "ACTIVE" ? "Tắt mã" : "Bật mã"} aria-label={`${c.status === "ACTIVE" ? "Tắt" : "Bật"} ${c.code}`} className={`rounded-lg border p-1.5 ${c.status === "ACTIVE" ? "text-amber-600" : "text-emerald-600"}`}><Power size={14} /></button>
                        )}
                        {c.usedCount === 0 && !c.bookingCount && <button onClick={() => setAction({ type: "delete", coupon: c })} title="Xoá" aria-label={`Xóa ${c.code}`} className="rounded-lg border p-1.5 text-red-600"><Trash2 size={14} /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination pagination={query.data?.pagination} onChange={(page) => set({ page })} />
        </QueryBoundary>
      </div>

      </section>
      {detail && <Modal title={`Chi tiết ${detail.code}`} onClose={()=>setDetail(null)} wide><div className="space-y-3 text-sm"><div className="sy-cp-voucher"><small>{detail.badge || "Ưu đãi"}</small><h2>{detail.title}</h2><strong>{discountText(detail)}</strong><p>{detail.shortDescription || detail.description}</p></div><p>Hiệu lực: {fmtDate(detail.startDate)} – {fmtDate(detail.endDate)} · {stateLabel(detail)}</p><p>Đơn tối thiểu: {money(detail.minBookingAmount || 0)}</p><p>Đã sử dụng: {detail.usedCount || 0} / {detail.usageLimit || "Không giới hạn"}</p><p>Phạm vi: {detail.applicableHotels?.length ? `${detail.applicableHotels.length} khách sạn được chỉ định` : "Mọi khách sạn"}; {detail.applicableRoomTypes?.length ? `${detail.applicableRoomTypes.length} loại phòng được chỉ định` : "Mọi loại phòng"}.</p>{!!detail.scopeHotels?.length && <p>Khách sạn: {detail.scopeHotels.map(x=>x.name).join(", ")}</p>}{!!detail.scopeRoomTypes?.length && <p>Loại phòng: {detail.scopeRoomTypes.map(x=>x.name).join(", ")}</p>}<p className="text-slate-500">Lượt dùng được ghi nhận khi tạo booking; không phải số đơn đã thanh toán. Hủy đơn không trả lại lượt dùng. Có {detail.bookingCount ?? 0} booking trong lịch sử.</p>{!!detail.terms?.length && <ul className="list-disc pl-5">{detail.terms.map((t,i)=><li key={i}>{t}</li>)}</ul>}<button className="sy-cp-btn" onClick={()=>{setForm({coupon:detail});setDetail(null)}}>Chỉnh sửa</button></div></Modal>}
      {form && <CouponForm coupon={form.coupon} onClose={() => setForm(null)} />}
      {action?.type === "toggle" && (
        <ConfirmModal
          title={action.coupon.status === "ACTIVE" ? "Tắt mã giảm giá" : "Bật mã giảm giá"} description={`${action.coupon.code} — ${action.coupon.status === "ACTIVE" ? "khách hàng sẽ không dùng được mã này cho booking mới." : "mã có thể dùng lại nếu đúng thời gian, còn lượt và thỏa điều kiện."} Đơn cũ không thay đổi.`}
          confirmLabel={action.coupon.status === "ACTIVE" ? "Tắt mã" : "Bật mã"} danger={action.coupon.status === "ACTIVE"}
          onConfirm={() => toggle.mutateAsync({ id: action.coupon._id, status: action.coupon.status === "ACTIVE" ? "INACTIVE" : "ACTIVE" })} onClose={() => setAction(null)} />
      )}
      {action?.type === "delete" && (
        <ConfirmModal title="Xoá mã giảm giá" danger confirmLabel="Xoá" description={`Xoá vĩnh viễn mã ${action.coupon.code}? Thao tác này không thể hoàn tác.`}
          onConfirm={() => remove.mutateAsync(action.coupon._id)} onClose={() => setAction(null)} />
      )}
    </div>
  );
}
