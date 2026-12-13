export function readBody(req) {
  return new Promise((resolve, reject) => {
    req.setEncoding("utf8");
    let raw = "";
    req.on("data", (c) => {
      raw += c;
    });
    req.on("end", () => resolve(raw));
    req.on("error", reject);
  });
}

