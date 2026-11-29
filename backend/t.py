import os
from pathlib import Path
import urllib.request
import certifi
from dotenv import load_dotenv
from pymongo import MongoClient
from pymongo.errors import ServerSelectionTimeoutError, ConfigurationError

load_dotenv(Path(__file__).with_name(".env"), override=True)
MONGO_URI = os.getenv("MONGODB_URI", "").strip().strip('"').strip("'")
if not MONGO_URI:
    raise RuntimeError("MONGODB_URI is missing in backend/.env")

def get_public_ip():
    try:
        return urllib.request.urlopen("https://api.ipify.org", timeout=5).read().decode("utf8")
    except Exception:
        return "Could not determine public IP"

def test_connection(use_certifi=False):
    mode = "WITH certifi" if use_certifi else "WITHOUT certifi (default)"
    print(f"\n--- Testing connection {mode} ---")
    
    try:
        if use_certifi:
            client = MongoClient(MONGO_URI, tlsCAFile=certifi.where(), serverSelectionTimeoutMS=5000)
        else:
            client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=5000)
            
        # Force a connection attempt by pinging the admin database
        client.admin.command("ping")
        print(f"✅ SUCCESS: Connected to MongoDB {mode}!")
        return True
        
    except ServerSelectionTimeoutError as e:
        print(f"❌ FAILED (Timeout/SSL): {e}")
    except ConfigurationError as e:
        print(f"❌ FAILED (Configuration/Auth): {e}")
    except Exception as e:
        print(f"❌ FAILED (Other error): {e}")
    return False

if __name__ == "__main__":
    print(f"Your current public IP: {get_public_ip()}")
    print("Ensure this exact IP is listed as 'Active' under Network Access in MongoDB Atlas.")
    
    # 1. Test standard connection
    if not test_connection(use_certifi=False):
        # 2. Fallback test with certifi
        test_connection(use_certifi=True)