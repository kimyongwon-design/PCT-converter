#!/bin/bash
cd "$(dirname "$0")"
exec .venv/bin/python pct_converter.py
