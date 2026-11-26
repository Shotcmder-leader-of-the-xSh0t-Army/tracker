# Kleiner Server zum Ausprobieren der App am PC (nur für die Entwicklung).
# Sagt dem Browser, dass er nichts zwischenspeichern soll – so ist nach
# jeder Änderung sofort die neueste Version zu sehen.
# Start: python server.py   →   http://localhost:8000
# Wichtig: immer Port 8000 benutzen, sonst sieht der Browser einen leeren Speicher.
import functools
import http.server
import os

PORT = 8000


class OhneZwischenspeicher(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    ordner = os.path.dirname(os.path.abspath(__file__))
    handler = functools.partial(OhneZwischenspeicher, directory=ordner)
    with http.server.ThreadingHTTPServer(("127.0.0.1", PORT), handler) as server:
        print(f"Server läuft: http://localhost:{PORT}")
        server.serve_forever()
