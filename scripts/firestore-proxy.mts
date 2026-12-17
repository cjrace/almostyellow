// Sits between the test browser and the Firestore emulator on Windows. The
// emulator closes the connection after each request without saying so in the
// response, and WebKit on Windows then sends its next request on the closed
// connection and fails it ("rewinding of the data stream failed"), which can
// leave a live listener silent. This keeps the browser's connections open and
// opens a new one to the emulator for each request.
import { createServer, request } from "node:http";
import { ports } from "../tests/ports.mts";

export function startFirestoreProxy() {
  const server = createServer((incoming, outgoing) => {
    const upstream = request(
      {
        host: "127.0.0.1",
        port: ports.firestore,
        method: incoming.method,
        path: incoming.url,
        headers: incoming.headers,
        agent: false,
      },
      (response) => {
        const headers = { ...response.headers };
        // These describe the emulator's connection, not the browser's
        delete headers.connection;
        delete headers["keep-alive"];
        delete headers["transfer-encoding"];
        outgoing.writeHead(response.statusCode ?? 502, headers);
        // Listeners get their answers in pieces, over minutes
        outgoing.flushHeaders();
        response.pipe(outgoing);
      },
    );
    upstream.on("error", () => outgoing.destroy());
    outgoing.on("close", () => upstream.destroy());
    incoming.pipe(upstream);
  });
  server.keepAliveTimeout = 120_000;
  server.listen(ports.firestoreProxy, "127.0.0.1");
}
