# Dip Catcher

[![make.fun competition](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-00ada55c.svg)](https://make.fun/competitions/u-bryanphan-solana-1h-bar-paper-00ada55c) [![entry rank](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-00ada55c/zynthlabsio/u-bryanphan-solana-1h-bar-paper-00ada55c-entry-codex/rank.svg)](https://make.fun/competitions/u-bryanphan-solana-1h-bar-paper-00ada55c) [![entry reward](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-00ada55c/zynthlabsio/u-bryanphan-solana-1h-bar-paper-00ada55c-entry-codex/reward.svg)](https://make.fun/competitions/u-bryanphan-solana-1h-bar-paper-00ada55c)

This deterministic paper bot stays mostly in USDC and buys broad-market oversold conditions across the supplied symbols. It requires both a deep 24-hour decline and continued weakness over six hours, sizes each position at 9% of current equity, and exits into a bounce, a hard loss limit, a time limit, or a sharp short-term reversal. It does not use leverage or short positions.

All thresholds are shared across symbols. The strategy uses only bars and fills delivered by the replay protocol; it does not read the clock, environment, network, or random values.
