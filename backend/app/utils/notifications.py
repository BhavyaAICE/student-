
import requests
import json
from typing import List, Dict, Any

EXPO_PUSH_API_URL = "https://exp.host/--/api/v2/push/send"

def send_push_notifications(tokens: List[str], title: str, message: str, data: Dict[str, Any] = None):
    """
    Send push notifications to multiple Expo push tokens.
    """
    if not tokens:
        return {"status": "skipped", "message": "No tokens provided"}

    # Expo limits batch size to 100
    chunk_size = 100
    results = []

    for i in range(0, len(tokens), chunk_size):
        chunk = tokens[i:i + chunk_size]
        
        messages = []
        for token in chunk:
            if not token.startswith("ExponentPushToken"):
                continue
                
            msg = {
                "to": token,
                "sound": "default",
                "title": title,
                "body": message,
                "data": data or {},
                "_displayInForeground": True
            }
            messages.append(msg)
        
        if not messages:
            continue

        try:
            response = requests.post(
                EXPO_PUSH_API_URL,
                headers={
                    "Accept": "application/json",
                    "Accept-encoding": "gzip, deflate",
                    "Content-Type": "application/json",
                },
                data=json.dumps(messages)
            )
            results.append(response.json())
        except Exception as e:
            print(f"Error sending push notifications: {e}")
            results.append({"status": "error", "error": str(e)})

    return results
