using CounterStrikeSharp.API;
using CounterStrikeSharp.API.Core;
using CounterStrikeSharp.API.Core.Attributes;
using Cs2RoutePractice.Commands;
using Cs2RoutePractice.Services;

namespace Cs2RoutePractice;

[MinimumApiVersion(300)]
public sealed class Cs2RoutePracticePlugin : BasePlugin
{
    public override string ModuleName => "Cs2RoutePractice";
    public override string ModuleVersion => "0.1.0";
    public override string ModuleAuthor => "CS2 Route Practice";
    public override string ModuleDescription => "CS2 竞技地图跑图练习插件：路线指引、道具瞄点、中文 HUD 提示、Bot 录制回放与混合控制";

    private StorageService _storage = null!;
    private RouteRenderer _renderer = null!;
    private BotDirector _botDirector = null!;
    private ScenarioRunner _runner = null!;
    private PracticeCommands _commands = null!;

    public override void Load(bool hotReload)
    {
        _storage = new StorageService(ModuleDirectory);
        _renderer = new RouteRenderer();
        _botDirector = new BotDirector(this, _storage);
        _runner = new ScenarioRunner(this, _storage, _renderer, _botDirector);
        _commands = new PracticeCommands(_storage, _runner, _botDirector, _renderer);

        _commands.Register(this);

        RegisterListener<Listeners.OnTick>(OnTick);
        RegisterListener<Listeners.OnMapStart>(OnMapStart);
        RegisterListener<Listeners.OnMapEnd>(OnMapEnd);
        RegisterListener<Listeners.OnClientDisconnect>(OnClientDisconnect);

        RegisterEventHandler<EventGrenadeThrown>(OnGrenadeThrown);
        RegisterEventHandler<EventPlayerHurt>(OnPlayerHurt);
        RegisterEventHandler<EventPlayerDeath>(OnPlayerDeath);
        RegisterEventHandler<EventPlayerConnectFull>(OnPlayerConnectFull);

        Server.PrintToConsole($"[Cs2RoutePractice] Loaded v{ModuleVersion}. BotController API ready: {_botDirector.IsApiAvailable}");
    }

    public override void Unload(bool hotReload)
    {
        _runner.StopScenario(clearHud: false);
        _botDirector.CleanupAll();
        _renderer.ClearAll();
    }

    private void OnTick()
    {
        _runner.OnTick();
    }

    private void OnMapStart(string mapName)
    {
        _runner.StopScenario(clearHud: false);
        _renderer.ClearAll();
        _botDirector.CleanupAll();
        Server.PrintToConsole($"[Cs2RoutePractice] Map started: {mapName}");
    }

    private void OnMapEnd()
    {
        _runner.StopScenario(clearHud: false);
        _renderer.ClearAll();
        _botDirector.CleanupAll();
    }

    private void OnClientDisconnect(int playerSlot)
    {
        _botDirector.OnPlayerDisconnect(playerSlot);
    }

    private HookResult OnGrenadeThrown(EventGrenadeThrown @event, GameEventInfo info)
    {
        var player = @event.Userid;
        if (player is { IsValid: true, IsBot: false })
        {
            _runner.OnGrenadeThrown(player, @event.Weapon ?? "");
        }
        return HookResult.Continue;
    }

    private HookResult OnPlayerHurt(EventPlayerHurt @event, GameEventInfo info)
    {
        var victim = @event.Userid;
        if (victim is { IsValid: true, IsBot: false })
        {
            _runner.OnPlayerHurt(victim);
        }
        return HookResult.Continue;
    }

    private HookResult OnPlayerDeath(EventPlayerDeath @event, GameEventInfo info)
    {
        var victim = @event.Userid;
        if (victim is { IsValid: true, IsBot: true })
        {
            _runner.OnBotKilled(victim, @event.Attacker);
        }
        return HookResult.Continue;
    }

    private HookResult OnPlayerConnectFull(EventPlayerConnectFull @event, GameEventInfo info)
    {
        var player = @event.Userid;
        if (player is { IsValid: true, IsBot: false })
        {
            AddTimer(2.5f, () =>
            {
                if (player is { IsValid: true })
                {
                    HudPresenter.Chat(player, "欢迎进入 \x06CS2 跑图练习服\x01！输入 \x05!rp start\x01 开始当前地图示范路线，输入 \x05!rp help\x01 查看全部指令。");
                }
            });
        }
        return HookResult.Continue;
    }
}
