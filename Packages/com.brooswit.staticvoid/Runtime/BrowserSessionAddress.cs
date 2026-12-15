using System;

namespace StaticVoid
{
    // The game supplies one compiled-in authority; URLs cannot override it.
    internal static class BrowserSessionAddress
    {
        internal static string Authority, Database, PageTemplate;

        internal static bool Requested(string page)
        {
            if (page == null || !page.Contains("?")) return false;
            foreach (string field in page.Substring(page.IndexOf('?') + 1).Split('&'))
                if (field.Split('=')[0].Equals("online", StringComparison.OrdinalIgnoreCase)) return true;
            return false;
        }

        internal static string Endpoint(string page)
        {
            if (!Uri.TryCreate(page, UriKind.Absolute, out var url) ||
                url.Port != 443 ||
                (url.Query != "?online=host" && url.Query != "?online=join")) return null;
            string authority = Authority;
            if (string.IsNullOrEmpty(authority) || authority != url.Host || url.HostNameType != UriHostNameType.Dns) return null;
            if (string.IsNullOrEmpty(PageTemplate)) return null;
            var parts = PageTemplate.Split(new[] { "{revision}" }, StringSplitOptions.None);
            if (parts.Length != 2 || !parts[0].StartsWith("/") || !parts[1].StartsWith("/") ||
                url.AbsolutePath.Length != parts[0].Length + 40 + parts[1].Length) return null;
            var revision = url.AbsolutePath.Substring(parts[0].Length, 40);
            foreach (char c in revision) if ("0123456789abcdef".IndexOf(c) < 0) return null;
            if (page != "https://" + authority + parts[0] + revision + parts[1] + url.Query)
                return null;
            return "wss://" + authority;
        }

        internal static bool Allowed(string page, string address, string database)
        {
            if (Requested(page)) return !string.IsNullOrEmpty(address) &&
                address == Endpoint(page) && database == Database;
            return false;
        }
    }
}
