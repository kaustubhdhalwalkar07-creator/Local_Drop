
import streamlit as st
from pathlib import Path
import streamlit.components.v1 as components


# --------------------------------------------------
# PAGE CONFIGURATION
# --------------------------------------------------

st.set_page_config(
    page_title="LocalDrop | File Sharing",
    page_icon="📡",
    layout="wide",
    initial_sidebar_state="collapsed",
)


# --------------------------------------------------
# PROJECT PATHS
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent

HTML_FILE = BASE_DIR / "index.html"
CSS_FILE = BASE_DIR / "style.css"
JS_FILE = BASE_DIR / "script.js"


# --------------------------------------------------
# CUSTOM STREAMLIT STYLE
# --------------------------------------------------

st.markdown("""
<style>
    #MainMenu {
        visibility: hidden;
    }

    footer {
        visibility: hidden;
    }

    header {
        background: transparent !important;
    }

    .stApp {
        background: #080d1b;
    }

    .block-container {
        padding-top: 0rem;
        padding-bottom: 0rem;
        max-width: 100%;
    }

    iframe {
        border: none !important;
    }
</style>
""", unsafe_allow_html=True)


# --------------------------------------------------
# CHECK FRONTEND FILES
# --------------------------------------------------

missing_files = []

for file_path in [HTML_FILE, CSS_FILE, JS_FILE]:
    if not file_path.exists():
        missing_files.append(file_path.name)


if missing_files:
    st.error(
        "Required LocalDrop frontend files are missing: "
        + ", ".join(missing_files)
    )

    st.info(
        "Make sure index.html, style.css, and script.js "
        "are in the same folder as streamlit_app.py."
    )

    st.stop()


# --------------------------------------------------
# LOAD FRONTEND FILES
# --------------------------------------------------

html_content = HTML_FILE.read_text(
    encoding="utf-8"
)

css_content = CSS_FILE.read_text(
    encoding="utf-8"
)

js_content = JS_FILE.read_text(
    encoding="utf-8"
)


# --------------------------------------------------
# PREPARE HTML
# --------------------------------------------------

# Remove references to external CSS and JS files
# because they will be embedded directly below.

html_content = html_content.replace(
    '<link rel="stylesheet" href="/style.css">',
    ""
)

html_content = html_content.replace(
    '<script src="/script.js"></script>',
    ""
)

# Embed the existing stylesheet
html_content = html_content.replace(
    "</head>",
    f"<style>{css_content}</style></head>"
)

# Embed the existing JavaScript
html_content = html_content.replace(
    "</body>",
    f"<script>{js_content}</script></body>"
)


# --------------------------------------------------
# DISPLAY LOCALDROP FRONTEND
# --------------------------------------------------

components.html(
    html_content,
    height=1100,
    scrolling=True,
)


# --------------------------------------------------
# FOOTER
# --------------------------------------------------

st.markdown("""
<div style="
    text-align:center;
    color:#7f8aa8;
    padding:20px;
    font-size:13px;
">
    LocalDrop · HTML · CSS · JavaScript · Python
</div>
""", unsafe_allow_html=True)
