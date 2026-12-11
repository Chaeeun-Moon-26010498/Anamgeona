"""Launch the same self-contained app, with optional live local menu-preference encoding."""
import argparse
import json
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parent
class Handler(BaseHTTPRequestHandler):
    def reply(self,status,body,mime='application/json; charset=utf-8'):
        raw=body if isinstance(body,bytes) else json.dumps(body,ensure_ascii=False).encode()
        self.send_response(status); self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(raw))); self.send_header('Cache-Control','no-store')
        self.end_headers(); self.wfile.write(raw)
    def do_GET(self):
        path=urlsplit(self.path).path
        if path in ('/','/index.html'): self.reply(200,(ROOT/'index.html').read_bytes(),'text/html; charset=utf-8')
        elif path=='/status': self.reply(200,{'live':self.server.live})
        else:self.reply(404,{'error':'주소를 확인하세요.'})
    def do_POST(self):
        if self.path!='/encode' or not self.server.live:
            self.reply(404,{'error':'로컬 AI 실행판에서 열어 주세요.'}); return
        if self.headers.get_content_type()!='application/json' or self.headers.get('Sec-Fetch-Site')=='cross-site':
            self.reply(403,{'error':'현재 앱에서 입력하세요.'}); return
        try:
            size=int(self.headers.get('Content-Length',0))
            if not 0<size<=2048:raise ValueError()
            obj=json.loads(self.rfile.read(size))
            phrase=obj.get('text') if isinstance(obj,dict) else None
            if not isinstance(phrase,str) or not 2<=len(phrase.strip())<=140:raise ValueError()
        except (TypeError,ValueError):
            self.reply(400,{'error':'선호 항목을 다시 선택해 주세요.'});return
        from semantic import encode
        try:
            with self.server.model_lock: vector=encode(phrase.strip())
            self.reply(200,{'vector':vector})
        except Exception:
            self.reply(500,{'error':'모델 분석에 실패했습니다. 다시 시도해 주세요.'})
    def log_message(self,*args):pass
if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--live',action='store_true',help='Load the local multilingual model for selected taste or ingredient preferences')
    p.add_argument('--no-browser',action='store_true'); p.add_argument('--port',type=int,default=0)
    args=p.parse_args()
    if args.live:
        from semantic import load
        load()
    server=ThreadingHTTPServer(('127.0.0.1',args.port),Handler)
    server.live=args.live;server.model_lock=threading.Lock()
    url=f'http://127.0.0.1:{server.server_port}/'
    print(url,flush=True)
    if not args.no_browser:webbrowser.open(url)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
