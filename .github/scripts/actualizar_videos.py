"""Descarga el feed RSS del canal de YouTube y lo guarda como videos.json.

Lo ejecuta la GitHub Action .github/workflows/videos.yml cada hora. La web lee
/videos.json desde su propio dominio, así que no depende de proxies CORS externos.
"""

import json
import sys
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

CHANNEL_ID = "UCDJHjhqvS83CbLJ2GA5kPng"
FEED_URL = f"https://www.youtube.com/feeds/videos.xml?channel_id={CHANNEL_ID}"
SALIDA = Path(__file__).resolve().parents[2] / "videos.json"
NS = {
    "atom": "http://www.w3.org/2005/Atom",
    "yt": "http://www.youtube.com/xml/schemas/2015",
}


def main() -> int:
    peticion = urllib.request.Request(FEED_URL, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(peticion, timeout=30) as respuesta:
        raiz = ET.fromstring(respuesta.read())

    videos = []
    for entrada in raiz.findall("atom:entry", NS):
        video_id = entrada.findtext("yt:videoId", default="", namespaces=NS)
        if not video_id:
            continue
        videos.append(
            {
                "id": video_id,
                "title": entrada.findtext("atom:title", default="", namespaces=NS),
                "published": entrada.findtext("atom:published", default="", namespaces=NS),
            }
        )

    if not videos:
        # No sobrescribir un videos.json bueno con uno vacío.
        print("El feed no trajo vídeos; se mantiene el videos.json actual.")
        return 1

    nuevo = json.dumps({"videos": videos}, ensure_ascii=False, indent=2) + "\n"
    if SALIDA.exists() and SALIDA.read_text(encoding="utf-8") == nuevo:
        print("Sin cambios.")
        return 0
    SALIDA.write_text(nuevo, encoding="utf-8")
    print(f"videos.json actualizado con {len(videos)} vídeos.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
