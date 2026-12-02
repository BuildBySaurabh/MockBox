export const STATUS_CODES: [number, string][] = [
  [200, "OK"], [201, "Created"], [202, "Accepted"], [204, "No Content"],
  [301, "Moved Permanently"], [302, "Found"], [304, "Not Modified"],
  [400, "Bad Request"], [401, "Unauthorized"], [403, "Forbidden"], [404, "Not Found"],
  [405, "Method Not Allowed"], [409, "Conflict"], [410, "Gone"], [415, "Unsupported Media Type"],
  [418, "I'm a teapot"], [422, "Unprocessable Content"], [429, "Too Many Requests"],
  [500, "Internal Server Error"], [501, "Not Implemented"], [502, "Bad Gateway"],
  [503, "Service Unavailable"], [504, "Gateway Timeout"],
];

export const BODYLESS_STATUSES = [204, 205, 304];

export const statusTone = (status: number) =>
  status < 300 ? "text-ok" : status < 400 ? "text-info" : status < 500 ? "text-warn" : "text-bad";

export const METHOD_TONE: Record<string, string> = {
  GET: "text-info", POST: "text-ok", PUT: "text-warn", PATCH: "text-warn", DELETE: "text-bad",
};
