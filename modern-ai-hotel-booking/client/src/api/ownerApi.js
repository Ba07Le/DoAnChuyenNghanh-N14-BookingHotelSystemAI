import api from "./apiClient";
export const ownerRequest = async (method, path, data) =>
  (await api.request({ method, url: `/owner${path}`, data })).data.data;
