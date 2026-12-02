import mongoose from "mongoose";

const amenitySchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    catalogKey: { type: String },
    archived: { type: Boolean, default: false },
    catalogRevision: { type: Number, default: 0 },
    name: {
      type: String,
      required: true,
      trim: true,
    },

    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    icon: {
      type: String,
      default: "",
    },

    category: {
      type: String,
      enum: ["BASIC", "ROOM", "HOTEL", "FOOD", "WELLNESS", "OTHER"],
      default: "BASIC",
    },
  },
  {
    timestamps: true,
    collection: "amenities",
  },
);

amenitySchema.index({ ownerId: 1, catalogKey: 1 }, { unique: true, partialFilterExpression: { ownerId: { $type: "objectId" }, catalogKey: { $type: "string" } } });

const Amenity = mongoose.model("Amenity", amenitySchema);

export default Amenity;
