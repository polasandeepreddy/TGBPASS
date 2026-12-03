"""Signs in with READ-ONLY Drive access for the Cloudflare live search.

Writes worker_token.json (keep private; git-ignored). Run once, in a browser.
"""
from pathlib import Path

from google_auth_oauthlib.flow import InstalledAppFlow

SITE = Path(__file__).resolve().parent
flow = InstalledAppFlow.from_client_secrets_file(
    str(SITE / 'credentials.json'), ['https://www.googleapis.com/auth/drive.readonly'])
creds = flow.run_local_server(port=0, access_type='offline', prompt='consent')
(SITE / 'worker_token.json').write_text(creds.to_json(), encoding='utf-8')
print('worker_token.json written')
