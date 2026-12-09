"""몸으로 배우는 기계학습 로컬 서버: python serve.py  → http://localhost:8765
웹캠(getUserMedia)은 localhost 또는 https 에서만 동작하므로 파일을 직접 열지 말고 이 서버로 여세요."""
import http.server, os, sys, webbrowser

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
os.chdir(os.path.dirname(os.path.abspath(__file__)))

class NoCache(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

if __name__ == '__main__':
    print(f'몸으로 배우는 기계학습: http://localhost:{PORT}  (종료: Ctrl+C)')
    if '--no-browser' not in sys.argv:
        webbrowser.open(f'http://localhost:{PORT}')
    http.server.ThreadingHTTPServer(('', PORT), NoCache).serve_forever()
