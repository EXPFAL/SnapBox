use std::collections::HashSet;
use std::net::Ipv4Addr;

use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkInterfaceInfo {
    pub name: String,
    pub ip: String,
    pub is_preferred: bool,
    pub is_virtual: bool,
}

const VIRTUAL_KEYWORDS: &[&str] = &[
    "wsl",
    "docker",
    "vmware",
    "vmnet",
    "virtualbox",
    "vbox",
    "vethernet",
    "hyper-v",
    "tap",
    "tun",
    "wireguard",
    "tailscale",
    "zerotier",
    "radmin",
    "hamachi",
    "npcap",
    "clash",
    "mihomo",
    "sing-box",
];

const PREFERRED_KEYWORDS: &[&str] = &[
    "wi-fi",
    "wifi",
    "wlan",
    "wireless",
    "ethernet",
    "以太网",
    "无线",
];

pub fn is_virtual_adapter_name(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    VIRTUAL_KEYWORDS.iter().any(|kw| lower.contains(kw))
}

fn is_preferred_adapter_name(name: &str) -> bool {
    let lower = name.to_lowercase();
    PREFERRED_KEYWORDS.iter().any(|kw| lower.contains(kw))
}

fn is_rfc1918_private(ip: Ipv4Addr) -> bool {
    let o = ip.octets();
    o[0] == 10 || (o[0] == 172 && (16..=31).contains(&o[1])) || (o[0] == 192 && o[1] == 168)
}

fn sort_rank(info: &NetworkInterfaceInfo, ip: Ipv4Addr) -> (u8, u8, String) {
    let private = is_rfc1918_private(ip);
    let preferred_name = is_preferred_adapter_name(&info.name);
    let tier = if !info.is_virtual && private && preferred_name {
        0
    } else if !info.is_virtual && private {
        1
    } else if !info.is_virtual {
        2
    } else if private {
        3
    } else {
        4
    };
    let sub_tier = match ip.octets() {
        [192, 168, ..] => 0,
        [10, ..] => 1,
        [172, ..] => 2,
        _ => 3,
    };
    (tier, sub_tier, info.name.clone())
}

pub fn list_lan_interfaces() -> Vec<NetworkInterfaceInfo> {
    let Ok(addrs) = if_addrs::get_if_addrs() else {
        return Vec::new();
    };

    let mut seen = HashSet::new();
    let mut ranked: Vec<(NetworkInterfaceInfo, Ipv4Addr)> = Vec::new();

    for iface in addrs {
        let std::net::IpAddr::V4(ip) = iface.ip() else {
            continue;
        };
        if ip.is_loopback() || ip.is_link_local() || ip.is_unspecified() {
            continue;
        }
        let ip_str = ip.to_string();
        if !seen.insert(ip_str.clone()) {
            continue;
        }
        let is_virtual = is_virtual_adapter_name(&iface.name);
        ranked.push((
            NetworkInterfaceInfo {
                name: iface.name,
                ip: ip_str,
                is_preferred: false,
                is_virtual,
            },
            ip,
        ));
    }

    ranked.sort_by(|a, b| sort_rank(&a.0, a.1).cmp(&sort_rank(&b.0, b.1)));

    let mut result: Vec<NetworkInterfaceInfo> = ranked.into_iter().map(|(info, _)| info).collect();
    if let Some(first) = result.first_mut() {
        first.is_preferred = true;
    }
    result
}

pub fn default_lan_ip() -> String {
    list_lan_interfaces()
        .into_iter()
        .next()
        .map(|i| i.ip)
        .unwrap_or_else(|| "127.0.0.1".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_virtual_adapter_names() {
        assert!(is_virtual_adapter_name("vEthernet (WSL)"));
        assert!(is_virtual_adapter_name("VMware Network Adapter VMnet8"));
        assert!(is_virtual_adapter_name("DockerNAT"));
        assert!(is_virtual_adapter_name("Tailscale"));
        assert!(is_virtual_adapter_name("Clash TUN"));
        assert!(!is_virtual_adapter_name("Wi-Fi"));
        assert!(!is_virtual_adapter_name("Ethernet"));
        assert!(!is_virtual_adapter_name("WLAN"));
    }

    #[test]
    fn ranks_physical_wifi_ahead_of_virtual_adapters() {
        let mut items = vec![
            (
                NetworkInterfaceInfo {
                    name: "vEthernet (WSL)".to_string(),
                    ip: "172.24.0.1".to_string(),
                    is_preferred: false,
                    is_virtual: true,
                },
                Ipv4Addr::new(172, 24, 0, 1),
            ),
            (
                NetworkInterfaceInfo {
                    name: "Local Bridge".to_string(),
                    ip: "10.0.0.5".to_string(),
                    is_preferred: false,
                    is_virtual: false,
                },
                Ipv4Addr::new(10, 0, 0, 5),
            ),
            (
                NetworkInterfaceInfo {
                    name: "Wi-Fi".to_string(),
                    ip: "192.168.1.42".to_string(),
                    is_preferred: false,
                    is_virtual: false,
                },
                Ipv4Addr::new(192, 168, 1, 42),
            ),
        ];

        items.sort_by(|a, b| sort_rank(&a.0, a.1).cmp(&sort_rank(&b.0, b.1)));
        assert_eq!(items[0].0.name, "Wi-Fi");
        assert_eq!(items[1].0.name, "Local Bridge");
        assert_eq!(items[2].0.name, "vEthernet (WSL)");
    }
}
