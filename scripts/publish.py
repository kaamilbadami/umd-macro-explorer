"""Upload and submit a packaged extension using Chrome Web Store API v2."""
import json
import os
import sys
import requests
from google.oauth2 import service_account
from google.auth.transport.requests import AuthorizedSession

def main():
    creds = service_account.Credentials.from_service_account_info(
        json.loads(os.environ["CWS_SERVICE_ACCOUNT"]),
        scopes=["https://www.googleapis.com/auth/chromewebstore"],
    )
    session = AuthorizedSession(creds)
    path = f"publishers/{os.environ['PUBLISHER_ID']}/items/{os.environ['ITEM_ID']}"
    base = "https://chromewebstore.googleapis.com"
    def checked(response):
        response.raise_for_status()
        return response.json()
    with open("extension.zip", "rb") as package:
        upload = checked(session.post(f"{base}/upload/v2/{path}:upload",
            data=package, headers={"Content-Type": "application/zip"}, timeout=120))
    state = upload.get("uploadState")
    if state != "SUCCEEDED":
        sys.exit(f"Upload not confirmed successful: {state!r}. Inspect the developer dashboard before retrying.")
    result = checked(session.post(f"{base}/v2/{path}:publish", json={}, timeout=120))
    if result.get("error"):
        sys.exit("Publish returned an error; inspect the developer dashboard.")
    print("Publish request accepted. Google review and publication remain pending.")

if __name__ == "__main__":
    main()
