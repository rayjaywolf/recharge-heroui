import hashlib
import hmac
import json
import os
import subprocess
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SECRET = os.environ["GITHUB_WEBHOOK_SECRET"].encode()


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        expected = "sha256=" + hmac.new(SECRET, body, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected, self.headers.get("X-Hub-Signature-256", "")):
            return self.reply(401, "invalid signature")
        event = self.headers.get("X-GitHub-Event")
        if event == "ping":
            return self.reply(200, "pong")
        if event == "push" and json.loads(body).get("ref") == "refs/heads/main":
            subprocess.run(["systemctl", "start", "--no-block", "neocharge-deploy.service"], check=False)
            return self.reply(202, "deploy started")
        return self.reply(200, "ignored")

    def reply(self, code, text):
        data = text.encode()
        self.send_response(code)
        self.send_header("Content-Type", "text/plain")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args):
        pass


ThreadingHTTPServer(("127.0.0.1", 9000), Handler).serve_forever()
