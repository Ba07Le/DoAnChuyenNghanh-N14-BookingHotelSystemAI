import { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { Building2, Check, X, EyeOff, Eye, Search, RefreshCw, Clock, ShieldCheck, MapPin, ImageOff, Star, History } from "lucide-react";
import { getImageUrl } from "../../utils/imageUrl";
import { useAdminHotels, useAdminHotel, useApproveHotel, useRejectHotel, useSetHotelStatus } from "../../hooks/useAdmin";
import { Badge, QueryBoundary, Pagination, ConfirmModal, Modal, Field, useDebounce, fmtDate, fmtDateTime, money, LABELS } from "../../components/admin/ui";

const TABS = ["", "PENDING_APPROVAL", "APPROVED", "REJECTED", "SUSPENDED", "DRAFT"];
const CARDS = [{s:"",label:"Tổng khách sạn",Icon:Building2},{s:"PENDING_APPROVAL",label:"Chờ duyệt",Icon:Clock},{s:"APPROVED",label:"Đã duyệt",Icon:ShieldCheck},{s:"SUSPENDED",label:"Tạm ngưng",Icon:EyeOff}];
const ACTIONS = { HOTEL_APPROVED:"Duyệt khách sạn", HOTEL_REJECTED:"Từ chối", HOTEL_SUSPENDED:"Tạm ngưng", HOTEL_RESTORED:"Mở lại" };
const statusName = s => LABELS[s] || s || "—";
function HotelPhoto({ hotel, large=false }) {
  const url = getImageUrl(hotel.images?.find(i=>i.isPrimary)?.url || hotel.images?.[0]?.url);
  const [bad,setBad] = useState(false);
  useEffect(()=>setBad(false),[url]);
  return <div className={`sy-ah-photo ${large?"large":""}`}>{url&&!bad?<img src={url} alt={hotel.name} loading="lazy" onError={()=>setBad(true)}/>:<ImageOff size={large?32:22} aria-label="Chưa có ảnh"/>}</div>;
}
function HotelDetail({ id, onClose, onAction }) {
  const q = useAdminHotel(id), h = q.data?.data;
  const rooms = h?.roomStats || {};
  const totalRooms = Object.values(rooms).reduce((a,b)=>a+b,0);
  const checklist = h ? [["Tên và địa chỉ",!!(h.name&&h.address?.addressLine&&h.address?.city)],["Ảnh khách sạn",!!h.images?.some(i=>i.url)],["Thông tin liên hệ",!!(h.contact?.phone||h.contact?.email)],["Mô tả",!!h.description?.trim()],["Loại phòng đang bán",h.roomTypes?.some(r=>r.status==="ACTIVE"&&r.totalRooms>0)],["Phòng vật lý",totalRooms>0]] : [];
  return <Modal title="Hồ sơ khách sạn" onClose={onClose} wide><QueryBoundary query={q}>{h&&<div className="sy-admin-hotels sy-ah-detail">
    <HotelPhoto hotel={h} large/><div className="sy-ah-detail-title"><div><h2>{h.name}</h2><p>{h.address?.city} · {h.starRating} sao · {h.hotelTypeId?.name || h.hotelType}</p></div><Badge value={h.status}/></div>
    <div className="sy-ah-detail-stats">{[["Loại phòng",h.roomTypes?.length||0],["Phòng vật lý",totalRooms],["Đơn chưa kết thúc",h.openBookings??0]].map(([label,v])=><div key={label}><small>{label}</small><strong>{v}</strong></div>)}</div>
    {h.openBookings>0&&<p className="sy-ah-warning">Có {h.openBookings} đơn chưa kết thúc (bao gồm đơn quá hạn chưa xử lý). Tạm ngưng không hủy các đơn này hoặc thay đổi thanh toán.</p>}
    {h.ownerId?.status&&h.ownerId.status!=="ACTIVE"&&<p className="sy-ah-warning">Tài khoản chủ sở hữu không hoạt động. Cần kiểm tra khả năng tiếp nhận và xử lý đơn trước khi công bố khách sạn.</p>}
    {h.status==="REJECTED"&&h.rejectReason&&<p className="sy-ah-warning">Lý do từ chối: {h.rejectReason}</p>}{h.status==="SUSPENDED"&&<p className="sy-ah-warning">Lý do tạm ngưng: {h.suspensionReason||"Không có ghi chú (dữ liệu cũ)"}</p>}
    <section><h3>Kiểm tra hồ sơ</h3><p className="sy-ah-note">Kiểm tra nhanh dữ liệu hiện có, không thay thế việc thẩm định. Không bắt buộc đủ phòng trước khi duyệt.</p><div className="sy-ah-checks">{checklist.map(([label,ok])=><div key={label} className={ok?"ok":"missing"}>{ok?<Check size={15}/>:<Clock size={15}/>} {label}<small>{ok?"Có dữ liệu":"Cần bổ sung"}</small></div>)}</div></section>
    <section><h3>Thông tin & chủ sở hữu</h3><div className="sy-ah-fields"><Field label="Địa chỉ">{[h.address?.addressLine,h.address?.district,h.address?.city].filter(Boolean).join(", ")||"—"}</Field><Field label="Điểm đến">{h.destinationId?.name||"—"}</Field><Field label="Chủ khách sạn">{h.ownerId?.fullName||"—"} · {h.ownerId?.email||"—"}</Field><Field label="Trạng thái tài khoản"><Badge value={h.ownerId?.status}/></Field><Field label="Liên hệ">{[h.contact?.phone,h.contact?.email].filter(Boolean).join(" · ")||"—"}</Field><Field label="Nhận / trả phòng">{h.policies?.checkInTime||"—"} / {h.policies?.checkOutTime||"—"}</Field><Field label="Điểm khách đánh giá">{h.reviewCount?`${Number(h.averageRating||0).toFixed(1)}/5 · ${h.reviewCount} lượt`:"Chưa có đánh giá"}</Field><Field label="Cập nhật xét duyệt">{h.reviewedAt?`${fmtDateTime(h.reviewedAt)} · ${h.reviewedBy?.fullName||"—"}`:"—"}</Field></div><p className="sy-ah-note">{h.description||"Chưa có mô tả."}</p><p className="sy-ah-note">Tiện nghi: {h.amenities?.map(a=>a.name).join(", ")||"Chưa có"}</p></section>
    <section><h3>Loại phòng & tình trạng vật lý</h3><p className="sy-ah-note">Sẵn sàng (kỹ thuật): {rooms.AVAILABLE||0} · Bảo trì: {rooms.MAINTENANCE||0} · Ngừng hoạt động: {rooms.INACTIVE||0}. Không phải số phòng trống theo ngày.</p><div className="sy-ah-list">{h.roomTypes?.map(r=><div key={r._id}><span><b>{r.name}</b><small>{r.capacity?.total??"—"} khách · {r.totalRooms} phòng · {r.bedType||"—"}</small></span><span><b>{money(r.basePrice)}</b><small>{r.status==="ACTIVE"?"Đang bán":"Ngừng bán"}</small></span></div>)}{!h.roomTypes?.length&&<p className="sy-ah-note">Chưa có loại phòng.</p>}</div></section>
    <section><h3>Trạng thái đặt phòng</h3><div className="sy-ah-states">{Object.entries(h.bookingStats||{}).map(([s,n])=><span key={s}><Badge value={s}/> <b>{n}</b></span>)}</div>{!Object.keys(h.bookingStats||{}).length&&<p className="sy-ah-note">Chưa có đơn đặt phòng.</p>}</section>
    {h.recentOpenBookings?.length>0&&<section><h3>Đơn chưa kết thúc cần lưu ý</h3><p className="sy-ah-note">Tối đa 5 đơn theo ngày nhận phòng sớm nhất. Có thể tra cứu bằng mã đơn tại mục Đặt phòng.</p><div className="sy-ah-list">{h.recentOpenBookings.map(b=><div key={b._id}><span><b>{b.bookingCode}</b><small>{fmtDate(b.checkIn)} – {fmtDate(b.checkOut)} · {b.rooms} phòng</small></span><span><Badge value={b.status}/> <Badge value={b.paymentStatus}/></span></div>)}</div></section>}
    <section><h3><History size={16}/> Lịch sử xét duyệt (10 gần nhất)</h3><div className="sy-ah-list">{h.activity?.map(a=><div key={a._id}><span><b>{ACTIONS[a.action]||a.action}</b><small>{a.actorId?.fullName||"—"} · {fmtDateTime(a.createdAt)}</small>{a.metadata?.reason&&<small>{a.metadata.reason}</small>}</span></div>)}{!h.activity?.length&&<p className="sy-ah-note">Chưa có nhật ký.</p>}</div></section>
    <div className="sy-ah-actions sy-ah-detail-actions"><HotelActions h={h} onAction={(type,hotel)=>{onClose();onAction(type,hotel);}}/><button className="sy-ah-btn" onClick={onClose}>Đóng</button></div>
  </div>}</QueryBoundary></Modal>;
}
function HotelActions({h,onAction,disabled=false}) {
  return <>{h.status==="PENDING_APPROVAL"&&<><button disabled={disabled} className="sy-ah-btn primary" onClick={()=>onAction("approve",h)}><Check size={15}/> Duyệt</button><button disabled={disabled} className="sy-ah-btn danger" onClick={()=>onAction("reject",h)}><X size={15}/> Từ chối</button></>}{h.status==="APPROVED"&&<><Link className="sy-ah-btn" to={`/hotels/${h.slug}`}>Xem trang</Link><button disabled={disabled} className="sy-ah-btn danger" onClick={()=>onAction("suspend",h)}><EyeOff size={15}/> Tạm ngưng</button></>}{h.status==="SUSPENDED"&&<button disabled={disabled} className="sy-ah-btn primary" onClick={()=>onAction("restore",h)}><Eye size={15}/> Mở lại</button>}</>;
}
export default function AdminHotels(){
  const [sp,setSp]=useSearchParams();
  const raw=sp.get("status"); const status=raw===null?"PENDING_APPROVAL":TABS.includes(raw)?raw:"";
  const [page,setPage]=useState(1),[limit,setLimit]=useState(8),[sort,setSort]=useState("default"),[text,setText]=useState("");
  const search=useDebounce(text);
  const q=useAdminHotels({status,search,page,limit,sort});
  const counts=q.data?.statusCounts, pagination=q.data?.pagination;
  const [detail,setDetail]=useState(null),[action,setAction]=useState(null);
  const approve=useApproveHotel(),reject=useRejectHotel(),setVis=useSetHotelStatus();
  const choose=s=>{setSp({status:s});setPage(1);};
  useEffect(()=>setPage(1),[status]);
  useEffect(()=>{if(!q.isPlaceholderData&&pagination&&page>pagination.totalPages)setPage(pagination.totalPages);},[page,pagination,q.isPlaceholderData]);
  const count=s=>!counts||q.isError?"—":s?(counts[s]||0):Object.values(counts).reduce((a,b)=>a+b,0);
  const onAction=(type,hotel)=>setAction({type,hotel});
  const configs={approve:{title:"Duyệt khách sạn",label:"Duyệt",desc:"Khách sạn sẽ được công bố; khả năng đặt phòng còn phụ thuộc loại phòng và tồn kho.",run:h=>approve.mutateAsync(h._id)},reject:{title:"Từ chối hồ sơ",label:"Từ chối",danger:true,reason:true,desc:"Owner nhận lý do và có thể chỉnh sửa rồi gửi duyệt lại.",run:(h,reason)=>reject.mutateAsync({id:h._id,reason})},suspend:{title:"Tạm ngưng nhận đặt phòng",label:"Tạm ngưng",danger:true,reason:true,desc:"Ẩn khỏi trang Customer và chặn đơn mới. Các booking, thanh toán, phòng vật lý và tồn kho hiện có vẫn giữ nguyên.",run:(h,reason)=>setVis.mutateAsync({id:h._id,status:"SUSPENDED",reason})},restore:{title:"Mở lại khách sạn",label:"Mở lại",desc:"Khách sạn được công bố lại. Không tự mở các loại phòng đã ngừng bán.",run:h=>setVis.mutateAsync({id:h._id,status:"APPROVED"})}};
  const cfg=action&&configs[action.type];
  return <div className="sy-admin-hotels mx-auto max-w-7xl space-y-4">
    <header className="sy-ah-head"><div><small>SEEYAHH! ADMIN MANAGEMENT</small><h1>Duyệt & quản lý khách sạn</h1><p>Kiểm tra hồ sơ, quản lý công bố và theo dõi hoạt động khách sạn.</p></div><button className="sy-ah-btn" disabled={q.isFetching} onClick={()=>q.refetch()}><RefreshCw size={16} className={q.isFetching?"animate-spin":""}/> Làm mới</button></header>
    <div className="sy-ah-cards">{CARDS.map(({s,label,Icon},i)=><button key={s} className={`sy-ah-card ${i===0?"primary":""} ${status===s?"active":""}`} aria-pressed={status===s} onClick={()=>choose(s)}><span>{label}<Icon size={19}/></span><strong>{count(s)}</strong><small>{s==="PENDING_APPROVAL"?"Hồ sơ cần kiểm tra":s==="SUSPENDED"?"Không nhận đơn mới":"Xem danh sách"}</small></button>)}</div>
    <section className="sy-ah-panel"><div className="sy-ah-panel-head"><div><h2>Danh sách khách sạn</h2><p>{q.isError?"Không tải được dữ liệu":`${pagination?.total??"—"} khách sạn phù hợp`}{q.isFetching?" · Đang cập nhật…":""}</p></div></div>
      <div className="sy-ah-tabs">{TABS.map(t=><button key={t} className={status===t?"active":""} aria-pressed={status===t} onClick={()=>choose(t)}>{t?statusName(t):"Tất cả"} <span>{count(t)}</span></button>)}</div>
      <div className="sy-ah-filters"><label>Tìm kiếm<div className="sy-ah-search"><Search size={16}/><input maxLength={100} value={text} onChange={e=>{setText(e.target.value);setPage(1);}} placeholder="Tên, địa chỉ, thành phố, chủ sở hữu"/></div></label><label>Sắp xếp<select value={sort} onChange={e=>{setSort(e.target.value);setPage(1);}}><option value="default">Theo trạng thái</option><option value="newest">Mới nhất</option><option value="oldest">Cũ nhất</option><option value="name">Tên A–Z</option><option value="rating">Điểm đánh giá cao</option></select></label></div>
      <div className="sy-ah-filter-foot"><button onClick={()=>{setText("");setSort("default");choose("");}}>Đặt lại bộ lọc</button><label>Hiển thị <select value={limit} onChange={e=>{setLimit(Number(e.target.value));setPage(1);}}>{[8,16,32].map(n=><option key={n}>{n}</option>)}</select> / trang</label></div>
      <QueryBoundary query={q} isEmpty={!q.data?.data?.length} emptyText="Không có khách sạn phù hợp." height="h-48"><div className="sy-ah-results">{q.data?.data?.map(h=><article key={h._id} className="sy-ah-row"><HotelPhoto hotel={h}/><div className="sy-ah-info"><button onClick={()=>setDetail(h._id)}>{h.name}</button><p><MapPin size={13}/> {h.address?.city||"—"} · {h.starRating} sao · {h.ownerId?.fullName||"Chưa rõ chủ sở hữu"}</p><p><Star size={13}/> {h.reviewCount?`${Number(h.averageRating||0).toFixed(1)}/5 (${h.reviewCount} đánh giá)`:"Chưa có đánh giá"} · Tạo {fmtDate(h.createdAt)}</p>{h.openBookings>0&&<small className="sy-ah-open">{h.openBookings} đơn chưa kết thúc</small>}{h.status==="REJECTED"&&h.rejectReason&&<small className="sy-ah-open">Lý do: {h.rejectReason}</small>}{h.status==="SUSPENDED"&&h.suspensionReason&&<small className="sy-ah-open">Lý do: {h.suspensionReason}</small>}</div><div className="sy-ah-status"><Badge value={h.status}/></div><div className="sy-ah-actions"><button className="sy-ah-btn" onClick={()=>setDetail(h._id)}><Eye size={15}/> Chi tiết</button><HotelActions h={h} onAction={onAction} disabled={q.isPlaceholderData}/></div></article>)}</div><Pagination pagination={pagination} onChange={setPage}/></QueryBoundary>
    </section><p className="sy-ah-note">Tạm ngưng chỉ dừng công bố và đặt mới. Đơn cũ, lịch sử thanh toán và đánh giá vẫn cần được bảo toàn.</p>
    {detail&&<HotelDetail id={detail} onClose={()=>setDetail(null)} onAction={onAction}/>}
    {action&&<ConfirmModal title={cfg.title} confirmLabel={cfg.label} danger={cfg.danger} askReason={cfg.reason} reasonLabel={action.type==="suspend"?"Lý do tạm ngưng (5–500 ký tự)":"Lý do từ chối (5–500 ký tự)"} description={`${action.hotel.name}. ${cfg.desc}${action.type==="suspend"?` Số đơn chưa kết thúc tại lần tải gần nhất: ${action.hotel.openBookings??"—"}.`:""}`} onConfirm={reason=>cfg.run(action.hotel,reason)} onClose={()=>setAction(null)}/>}
  </div>;
}
