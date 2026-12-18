"""Run the trusted, checkout-local identity reader; never execute Web or game scripts."""
import json
import os
from pathlib import Path
import subprocess


def package_metadata(target, profile, web, cfg):
    reader = Path(__file__).resolve().with_suffix('.mjs')
    result = subprocess.run(['node', reader, target, profile, web], check=False,
                            env={'PATH': os.environ['PATH']}, timeout=30,
                            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if result.returncode:
        raise ValueError('versioned Solo identity or Web verification failed')
    pkg = json.loads(result.stdout)
    if any(pkg[k] != cfg[k] for k in ('name', 'productName', 'version')):
        raise ValueError('inconsistent Solo config')
    return pkg
