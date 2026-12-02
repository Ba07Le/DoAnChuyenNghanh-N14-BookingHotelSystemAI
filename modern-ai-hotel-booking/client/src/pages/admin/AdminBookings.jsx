import { useState } from "react";
import { Search, RefreshCw, CalendarDays, Clock, Wallet, BedDouble, Eye, Ban } from "lucide-react";
import { useAdminBookings, useAdminBooking, useCancelBooking } from "../../hooks/useAdmin";
import { Badge, QueryBoundary, Pagination, ConfirmModal, Modal, Field, useDebounce, fmtDate, fmtDateTime, money, LABELS } from "../../components/admin/ui";

const initial = {search:"", status:"", paymentStatus:"", hotelId:"", mode:"all", dateField:"createdAt", from:"", to:"", sort:"newest", limit:10, page:1};
const modes = [["all","Tất cả"],["arrivals","Nhận hôm nay"],["departures","Trả hôm nay"],["staying","Đang lưu trú"],["overdue","Quá hạn"],["paymentReview","Cần đối soát tiền"],["unpaid","Chưa thanh toán"]];
const statuses = ["PENDING","PENDING_PAYMENT","CONFIRMED","CHECKED_IN","COMPLETED","CANCELLED","NO_SHOW"];
const methods = {CASH:"Tiền mặt",SEPAY:"SePay",ZALOPAY:"ZaloPay",STRIPE:"Stripe",MOCK:"Mô phỏng"};
const paymentLabels = {PENDING:"Chờ xử lý",SUCCEEDED:"Thành công",FAILED:"Thất bại",REFUNDED:"Đã hoàn tiền"};
const rooms = rows => (rows||[]).map(r=>r.roomNumber).filter(Boolean).join(", ") || "—";
const overdueLabels={arrival:"Quá hạn nhận phòng",departure:"Quá hạn trả phòng",stay:"Hết kỳ lưu trú, chưa xử lý"};
function Flags({b}) {return <div className="sy-ab-flags">{b.overdueKind&&<span>{overdueLabels[b.overdueKind]}</span>}{b.actions?.paymentReview&&<span>Cần đối soát tiền</span>}</div>;}
function BookingDetail({id,onClose,onCancel}) {
  const q=useAdminBooking(id), b=q.data?.data;
  return <Modal title={b?`Đặt phòng ${b.bookingCode}`:"Chi tiết đặt phòng"} onClose={onClose} wide>
    <QueryBoundary query={q}>{b&&<div className="sy-ab-detail">
      <div className="sy-ab-total"><div><small>Giá trị đơn</small><strong>{money(b.totalAmount)}</strong></div><div className="sy-ab-actions"><Badge value={b.status}/><Badge value={b.paymentStatus}/></div></div>
      <Flags b={b}/>
      <div className="sy-ab-detail-grid">
        <section><h4>Khách lưu trú</h4><Field label="Họ tên">{b.guestInfo?.fullName||b.userId?.fullName||"—"}</Field><Field label="Email">{b.guestInfo?.email||b.userId?.email||"—"}</Field><Field label="Điện thoại">{b.guestInfo?.phone||"—"}</Field><Field label="Số khách">{b.guests?.adults??0} người lớn, {b.guests?.children??0} trẻ em</Field><Field label="Ghi chú">{b.guestInfo?.note||"—"}</Field></section>
        <section><h4>Kỳ lưu trú</h4><Field label="Khách sạn">{b.hotelId?.name}</Field><Field label="Loại phòng">{b.roomTypeId?.name} × {b.rooms}</Field><Field label="Nhận – trả">{fmtDate(b.checkIn)} → {fmtDate(b.checkOut)} · {b.nights} đêm</Field><Field label="Đã nhận">{fmtDateTime(b.checkedInAt)}</Field><Field label="Đã trả">{fmtDateTime(b.checkedOutAt)}</Field><Field label="Đối soát lưu trú">{fmtDateTime(b.reconciledAt)}</Field></section>
        <section><h4>Chi phí lúc đặt</h4><Field label="Giá/đêm">{money(b.pricePerNight)}</Field><Field label="Tạm tính">{money(b.subtotal)}</Field><Field label="Giảm giá">{money(b.discount)} {b.couponCode&&`(${b.couponCode})`}</Field><Field label="Ngày tạo">{fmtDateTime(b.createdAt)}</Field></section>
        <section><h4>Phòng vật lý {b.status==="CANCELLED"||b.status==="NO_SHOW"||b.status==="COMPLETED"?"(lịch sử)":"đã gán"}</h4><p>{rooms(b.assignedRooms)}</p><p className="sy-ab-muted">Gán/đổi phòng do Hotel Owner thực hiện.</p>{!!b.roomAssignmentHistory?.length&&<details><summary>Lịch sử đổi phòng ({b.roomAssignmentHistory.length})</summary>{b.roomAssignmentHistory.map((r,i)=><p key={i}>{fmtDateTime(r.at)} · {rooms(r.from)} → {rooms(r.to)}</p>)}</details>}</section>
      </div>
      <section><h4>Lịch sử thanh toán</h4>{b.payments?.length?b.payments.map((p,i)=><div key={p._id||i} className="sy-ab-payment"><div><strong>{methods[p.method]||p.method} · {money(p.amount)}</strong><small>{paymentLabels[p.status]||p.status} · {fmtDateTime(p.paidAt||p.createdAt)}</small>{p.providerTransactionId&&<small>Mã giao dịch: {p.providerTransactionId}</small>}</div></div>):<p className="sy-ab-muted">Chưa có giao dịch.</p>}</section>
      {(b.cancelledAt||b.status==="CANCELLED"||b.noShowAt||b.latePaymentAt||b.paymentReconciledAt)&&<section><h4>Xử lý ngoại lệ</h4>{(b.cancelledAt||b.status==="CANCELLED")&&<p>Hủy: {fmtDateTime(b.cancelledAt)} · {({ADMIN:"Admin",OWNER:"Hotel Owner",CUSTOMER:"Khách hàng"})[b.cancelledBy]||b.cancelledBy||"—"} · {b.cancellationReason||"Không ghi nhận lý do"}</p>}{b.noShowAt&&<p>No-show: {fmtDateTime(b.noShowAt)} · {b.noShowReason}</p>}{b.latePaymentAt&&<p>Tiền đến muộn: {fmtDateTime(b.latePaymentAt)}</p>}{b.paymentReconciledAt&&<p>Đã đối soát tiền: {fmtDateTime(b.paymentReconciledAt)} · {b.paymentReconciliationNote}</p>}</section>}
      <div className="sy-ab-footer"><p className="sy-ab-muted">{b.actions?.cancel?"Có thể hủy trước ngày nhận nếu chưa thu tiền.":"Không đủ điều kiện hủy. Các nghiệp vụ lưu trú và đối soát do Owner xử lý."}</p>{b.actions?.cancel&&<button className="sy-ab-btn danger" onClick={()=>onCancel(b)}><Ban size={15}/> Hủy đơn</button>}</div>
    </div>}</QueryBoundary>
  </Modal>;
}
export default function AdminBookings(){
  const [f,setF]=useState(initial), [detailId,setDetailId]=useState(null), [target,setTarget]=useState(null);
  const search=useDebounce(f.search), q=useAdminBookings({...f,search}), cancel=useCancelBooking();
  const set=patch=>setF(s=>({...s,...patch,page:patch.page??1}));
  const counts=q.data?.counts||{}, pagination=q.data?.pagination;
  const quick=[{key:"all",label:"Tổng đặt phòng",icon:CalendarDays},{key:"staying",label:"Đang lưu trú",icon:BedDouble},{key:"overdue",label:"Đơn quá hạn",icon:Clock},{key:"paymentReview",label:"Cần đối soát tiền",icon:Wallet}];
  return <div className="sy-admin-bookings">
    <header className="sy-ab-banner"><div><small>SEEYAHH! ADMIN MANAGEMENT</small><h1>Quản lý đặt phòng</h1><p>Giám sát đặt phòng, thanh toán và tình trạng lưu trú toàn hệ thống.</p></div><button className="sy-ab-btn" disabled={q.isFetching} onClick={()=>q.refetch()}><RefreshCw size={16} className={q.isFetching?"animate-spin":""}/> Làm mới</button></header>
    <div className="sy-ab-stats">{quick.map(({key,label,icon:Icon})=><button key={key} type="button" aria-pressed={f.mode===key} className={`sy-ab-stat ${key==="all"?"primary":""}`} onClick={()=>setF({...initial,mode:key})}><span>{label}<Icon size={19}/></span><strong>{counts[key]??"—"}</strong><small>Toàn hệ thống · Lọc nhanh</small></button>)}</div>
    <section className="sy-ab-card"><div className="sy-ab-heading"><div><h2>Danh sách đặt phòng</h2><p>{pagination?.total??"—"} đơn phù hợp</p></div><label>Hiển thị <select value={f.limit} onChange={e=>set({limit:Number(e.target.value)})}>{[10,20,50].map(n=><option key={n}>{n}</option>)}</select></label></div>
      <div className="sy-ab-modes">{modes.map(([v,t])=><button key={v} aria-pressed={f.mode===v} className="sy-ab-btn" onClick={()=>set({mode:v})}>{t} <small>{counts[v]??"—"}</small></button>)}</div>
      <div className="sy-ab-filters">
        <label className="sy-ab-search">Tìm kiếm<div><Search size={16}/><input value={f.search} onChange={e=>set({search:e.target.value})} placeholder="Mã đơn, khách, SĐT, phòng, khách sạn…"/></div></label>
        <label>Khách sạn<select value={f.hotelId} onChange={e=>set({hotelId:e.target.value})}><option value="">Tất cả khách sạn</option>{(q.data?.hotels||[]).map(h=><option key={h._id} value={h._id}>{h.name}</option>)}</select></label>
        <label>Trạng thái<select value={f.status} onChange={e=>set({status:e.target.value})}><option value="">Tất cả</option>{statuses.map(s=><option key={s} value={s}>{LABELS[s]||s}</option>)}</select></label>
        <label>Thanh toán<select value={f.paymentStatus} onChange={e=>set({paymentStatus:e.target.value})}><option value="">Tất cả</option>{["UNPAID","PAID","REFUNDED"].map(s=><option key={s} value={s}>{LABELS[s]||s}</option>)}</select></label>
        <label>Lọc theo ngày<select value={f.dateField} onChange={e=>set({dateField:e.target.value})}><option value="createdAt">Ngày tạo đơn</option><option value="checkIn">Ngày nhận</option><option value="checkOut">Ngày trả</option></select></label>
        <label>Từ ngày<input type="date" value={f.from} max={f.to||undefined} onChange={e=>set({from:e.target.value})}/></label>
        <label>Đến ngày<input type="date" value={f.to} min={f.from||undefined} onChange={e=>set({to:e.target.value})}/></label>
        <label>Sắp xếp<select value={f.sort} onChange={e=>set({sort:e.target.value})}>{[["newest","Mới nhất"],["oldest","Cũ nhất"],["arrival","Ngày nhận sớm nhất"],["departure","Ngày trả sớm nhất"],["amount","Giá trị cao nhất"]].map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>
      </div>
      <div className="sy-ab-heading sy-ab-sub"><button className="sy-ab-reset" onClick={()=>setF({...initial})}>Đặt lại bộ lọc</button><p>Thống kê nhanh không phụ thuộc bộ lọc bảng.</p></div>
      <QueryBoundary query={q} isEmpty={!q.data?.data?.length} emptyText="Không tìm thấy đặt phòng phù hợp." height="h-64">
        <div className="sy-ab-table"><table><thead><tr>{["Mã đơn / khách","Khách sạn / phòng","Nhận – trả","Tổng tiền","Trạng thái","Thao tác"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{q.data?.data?.map(b=><tr key={b._id}>
          <td><button className="sy-ab-reset" onClick={()=>setDetailId(b._id)}>{b.bookingCode}</button><div>{b.guestInfo?.fullName||b.userId?.fullName||"Khách vãng lai"}</div><small>{b.guestInfo?.email||b.userId?.email||"—"}</small></td>
          <td>{b.hotelId?.name||"—"}<small>{b.roomTypeId?.name||"—"} × {b.rooms}</small><small>{b.assignedRooms?.length?`Phòng ${rooms(b.assignedRooms)}${["CANCELLED","COMPLETED","NO_SHOW"].includes(b.status)?" (lịch sử)":""}`:"Chưa gán phòng"}</small></td>
          <td className="sy-ab-date">{fmtDate(b.checkIn)}<small>→ {fmtDate(b.checkOut)} · {b.nights} đêm</small></td><td><strong>{money(b.totalAmount)}</strong><small>{(b.paymentMethods||[]).map(m=>methods[m]||m).join(", ")||"—"}</small></td>
          <td><div className="sy-ab-actions"><Badge value={b.status}/><Badge value={b.paymentStatus}/></div><Flags b={b}/></td>
          <td><div className="sy-ab-actions"><button className="sy-ab-btn" onClick={()=>setDetailId(b._id)}><Eye size={14}/> Chi tiết</button>{b.actions?.cancel&&<button className="sy-ab-btn danger" onClick={()=>setTarget(b)}>Hủy</button>}</div></td>
        </tr>)}</tbody></table></div>
        <Pagination pagination={pagination} onChange={page=>set({page})}/>
      </QueryBoundary>
      {!q.isLoading&&!q.isError&&!q.data?.data?.length&&f.page>1&&<button className="sy-ab-btn" onClick={()=>set({page:1})}>Về trang đầu</button>}
      <p className="sy-ab-note">Admin chỉ giám sát và hủy đơn đủ điều kiện. Không tự xác nhận thanh toán, đổi phòng hoặc hoàn tiền.</p>
    </section>
    {detailId&&<BookingDetail id={detailId} onClose={()=>setDetailId(null)} onCancel={b=>{setDetailId(null);setTarget(b);}}/>}
    {target&&<ConfirmModal title={`Hủy đặt phòng ${target.bookingCode}`} danger askReason reasonLabel="Lý do hủy" confirmLabel="Hủy đặt phòng" description="Hệ thống trả lại tồn phòng cho đúng kỳ lưu trú, đóng giao dịch đang chờ và giữ lịch sử gán phòng. Khách có tài khoản và chủ khách sạn nhận thông báo. Không thực hiện hoàn tiền." onConfirm={reason=>cancel.mutateAsync({id:target._id,reason})} onClose={()=>setTarget(null)}/>}
  </div>;
}
