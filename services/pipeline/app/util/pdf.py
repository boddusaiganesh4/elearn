"""PyMuPDF is not thread-safe: the job worker and the page previews take this lock around every call into it.

Never hold it across a model call; extraction can wait minutes for one.
"""
import threading

PDF_LOCK = threading.RLock()
