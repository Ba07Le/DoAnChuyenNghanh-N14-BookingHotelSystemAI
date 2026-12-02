import { getImageUrl } from "../../utils/imageUrl";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useWishlist } from "../../context/WishlistContext";
import {
  ArrowUpRight,
  Bath,
  Heart,
  MapPin,
  Star,
  Waves,
  Wifi,
  Wind,
} from "lucide-react";

function HotelCard({ hotel, searchParams = "" }) {
  const { isLiked, toggleLike } = useWishlist();
  const [saving, setSaving] = useState(false);

  const hotelId = hotel._id || hotel.id;
  const liked = isLiked(hotelId);

  const handleWishlist = async () => {
    if (!hotelId || saving) return;

    setSaving(true);

    try {
      await toggleLike(hotelId);
    } finally {
      setSaving(false);
    }
  };

  const formatPrice = (price) => {
    return new Intl.NumberFormat("vi-VN").format(price);
  };

  const getAmenityIcon = (amenity) => {
    const text = (
      typeof amenity === "string" ? amenity : amenity?.name || ""
    ).toLowerCase();
    if (text.includes("wi-fi")) return <Wifi size={14} />;
    if (text.includes("hồ bơi")) return <Waves size={14} />;
    if (text.includes("điều hòa")) return <Wind size={14} />;
    if (text.includes("bồn tắm")) return <Bath size={14} />;
    return null;
  };

  return (
    <article className="sy-card sy-hotel-card group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl">
      <div className="sy-hotel-card-layout">
        {/* IMAGE */}
        <div className="sy-hotel-card-media relative overflow-hidden">
          <img
            src={getImageUrl(hotel.image)}
            alt={hotel.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
          />

          {/* Gradient */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent opacity-70" />

          {/* Featured */}
          {hotel.featured && (
            <div className="absolute left-4 top-4 rounded-full bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lg">
              Nổi bật
            </div>
          )}

          {/* Wishlist */}
          <button
            type="button"
            onClick={handleWishlist}
            disabled={saving}
            aria-label={liked ? "Bỏ khỏi Wishlist" : "Thêm vào Wishlist"}
            aria-pressed={liked}
            className="
    absolute right-4 top-4
    flex h-10 w-10
    items-center justify-center
    rounded-full
    bg-white/90
    text-slate-700
    shadow-lg
    backdrop-blur
    transition-all
    duration-200
    hover:scale-105
    disabled:cursor-wait
    disabled:opacity-60
  "
          >
            <Heart
              size={18}
              className={liked ? "fill-red-500 text-red-500" : "text-slate-700"}
            />
          </button>
        </div>

        {/* CONTENT */}
        <div className="sy-hotel-card-content flex min-w-0 flex-1 flex-col">
          <div className="flex flex-1 flex-col">
            {/* Hotel type */}
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-blue-600">
              {{
                HOTEL: "Khách sạn",
                RESORT: "Resort",
                VILLA: "Villa",
                APARTMENT: "Căn hộ",
                HOMESTAY: "Homestay",
                BOUTIQUE: "Boutique Hotel",
              }[hotel.hotelType] || "Nơi lưu trú"}
            </div>

            {/* Name */}
            <h2 className="text-xl font-bold text-slate-900 transition-colors group-hover:text-blue-600">
              {hotel.name}
            </h2>

            {/* Stars */}
            <div className="mt-2 flex items-center gap-2">
              <div className="flex">
                {Array.from({ length: hotel.stars || 0 }).map((_, index) => (
                  <Star
                    key={index}
                    size={14}
                    className="fill-amber-400 text-amber-400"
                  />
                ))}
              </div>

              <span className="text-xs text-slate-400">{hotel.stars} sao</span>
            </div>

            {/* Location */}
            <div className="mt-3 flex items-start gap-2 text-sm text-slate-500">
              <MapPin size={16} className="mt-0.5 shrink-0 text-slate-400" />

              <span>
                {typeof hotel.address === "string"
                  ? hotel.address
                  : [
                      hotel.address?.addressLine,
                      hotel.address?.district,
                      hotel.address?.city,
                    ]
                      .filter(Boolean)
                      .join(", ")}
              </span>
            </div>

            {/* Rating */}
            {Number(hotel.reviews) > 0 ? (
              <div className="sy-hotel-rating">
                <strong>{hotel.rating}</strong>
                <div>
                  <p>
                    {hotel.rating >= 4.8
                      ? "Xuất sắc"
                      : hotel.rating >= 4.5
                        ? "Rất tốt"
                        : hotel.rating >= 4
                          ? "Tốt"
                          : "Đánh giá khách hàng"}
                  </p>
                  <small>{hotel.reviews} đánh giá</small>
                </div>
              </div>
            ) : (
              <p className="sy-hotel-unrated">Chưa có đánh giá</p>
            )}

            {/* Amenities */}
            <div className="mt-5 flex flex-wrap gap-2">
              {(hotel.amenities || []).slice(0, 4).map((amenity, i) => {
                const label =
                  typeof amenity === "string" ? amenity : amenity?.name;
                return (
                  <span
                    key={amenity?._id || label || i}
                    className="flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600"
                  >
                    {getAmenityIcon(amenity)}
                    {label}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Bottom */}
          <div className="sy-hotel-card-bottom">
            {/* Room */}
            <div className="sy-hotel-room">
              <p className="text-xs text-slate-400">Phòng đề xuất</p>

              <p className="mt-1 text-sm font-semibold text-slate-700">
                {hotel.roomType}
              </p>
            </div>

            {/* Price */}
            <div className="sy-hotel-price">
              <p className="text-xs text-slate-400">Từ</p>

              <div className="mt-1">
                <span className="text-xl font-bold text-slate-900">
                  {formatPrice(hotel.price)}
                </span>

                <span className="ml-1 text-xs text-slate-400">đ / đêm</span>
              </div>

              <p className="mt-1 text-xs text-slate-400">
                Đã bao gồm thuế & phí
              </p>
            </div>

            {/* CTA */}
            <Link
              to={`/hotels/${hotel.slug}${searchParams ? `?${searchParams}` : ""}`}
              className="
    inline-flex
    shrink-0
    items-center
    justify-center
    whitespace-nowrap
    rounded-xl
    bg-blue-600
    px-6 py-3
    text-sm
    font-semibold
    !text-white
    shadow-sm
    transition-all
    duration-200
    hover:bg-blue-700
    hover:!text-white
    hover:shadow-lg
    active:scale-[0.98]
  "
            >
              Xem chi tiết <ArrowUpRight size={16} />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

export default HotelCard;
