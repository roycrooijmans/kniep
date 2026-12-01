# Home Assistant add-on wrapper. HA injects SESSION_SECRET via options at
# build/run time once the settings schema is fleshed out (see config.yaml).
# For now this simply reuses the standalone image and points DATA_DIR at the
# add-on's persistent /data mount, which Home Assistant provides automatically.
FROM ghcr.io/prutswerk/budget:latest
ENV DATA_DIR=/data
