"""Run the browser validation suite without third-party Python dependencies."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import shutil
import subprocess
import tempfile
import threading


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def main():
    root = Path(__file__).resolve().parents[1]
    candidates = [
        os.environ.get('BROWSER_PATH'),
        shutil.which('chromium'), shutil.which('google-chrome'),
        r'C:\Program Files\Google\Chrome\Application\chrome.exe',
        r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
    ]
    browser = next((path for path in candidates if path and Path(path).is_file()), None)
    if not browser:
        raise SystemExit('Install Chrome or Edge, or set BROWSER_PATH to a Chromium browser executable.')
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=str(root)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    # Keep the disposable browser profile within an explicitly checked temp path.
    profile = Path(tempfile.mkdtemp(prefix='solar-map-validation-')).resolve()
    profile.relative_to(Path(tempfile.gettempdir()).resolve())
    assert profile.name.startswith('solar-map-validation-')
    try:
        result = subprocess.run([
            browser, '--headless=new', '--disable-gpu', '--no-first-run',
            '--no-default-browser-check', '--disable-background-networking',
            '--disable-extensions', f'--user-data-dir={profile}',
            '--dump-dom', '--virtual-time-budget=20000',
            f'http://127.0.0.1:{server.server_port}/tests/validation.html',
        ], capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=60,
           creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        import re
        from html import unescape
        summary = re.search(r'<p id="summary">(.*?)</p>', result.stdout)
        print(unescape(summary.group(1)) if summary else 'Browser did not return a validation summary.')
        failures = re.findall(r'<li class="fail">(.*?)</li>', result.stdout, re.DOTALL)
        for failure in failures:
            print(unescape(failure))
        if result.returncode or '<body data-status="pass">' not in result.stdout:
            if not summary:
                print(result.stderr[-2000:])
            raise SystemExit(1)
    finally:
        server.shutdown()
        # Verify the deletion target again before removing the disposable profile.
        profile.relative_to(Path(tempfile.gettempdir()).resolve())
        assert profile.name.startswith('solar-map-validation-')
        shutil.rmtree(profile, ignore_errors=True)


if __name__ == '__main__':
    main()
