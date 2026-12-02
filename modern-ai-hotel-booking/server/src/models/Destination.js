import mongoose from "mongoose";

const destinationSchema = new mongoose.Schema(
  {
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

    shortDescription: {
      type: String,
      default: "",
      trim: true,
    },

    description: {
      type: String,
      default: "",
      trim: true,
    },

    image: {
      url: {
        type: String,
        default: "",
      },

      publicId: {
        type: String,
        default: "",
      },
    },

    country: {
      type: String,
      default: "Vietnam",
      trim: true,
    },

    region: {
      type: String,
      default: "",
      trim: true,
    },

    highlights: { type: String, default: "" },
    activities: { type: String, default: "" },
    cuisine: { type: String, default: "" },
    travelTips: { type: String, default: "" },
    bestTime: { type: String, default: "" },
    gallery: [{ type: String }],

    linkRevision: { type: Number, default: 0, select: false },

    hotelCount: {
      type: Number,
      default: 0,
    },

    featured: {
      type: Boolean,
      default: false,
    },

    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
    },

    sortOrder: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    collection: "destinations",
  },
);

destinationSchema.index({
  status: 1,
  featured: 1,
  sortOrder: 1,
});

const Destination = mongoose.model("Destination", destinationSchema);

export default Destination;
