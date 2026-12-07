using NAudio.Wave;
using NAudio.Wave.SampleProviders;
using NAudio.CoreAudioApi;

namespace LLTVAudioBridge;

public sealed class MainForm : Form
{
    private readonly ComboBox narratorInput = NewCombo();
    private readonly ComboBox commentatorInput = NewCombo();
    private readonly ComboBox narratorOutput = NewCombo();
    private readonly ComboBox commentatorOutput = NewCombo();
    private readonly ComboBox mixOutput = NewCombo();
    private readonly ComboBox remoteReturnDevice = NewCombo();
    private readonly Button startButton = new() { Text = "Iniciar Audio Bridge", AutoSize = true };
    private readonly Button stopButton = new() { Text = "Parar", AutoSize = true, Enabled = false };
    private readonly Label status = new() { AutoSize = true, Text = "Aguardando configuração." };
    private readonly TrackBar narratorGain = NewGain();
    private readonly TrackBar commentatorGain = NewGain();
    private readonly TrackBar narratorMixGain = NewGain();
    private readonly TrackBar commentatorMixGain = NewGain();
    private readonly TrackBar remoteMixGain = NewGain();
    private readonly CheckBox narratorMute = new() { Text = "Mudo", AutoSize = true };
    private readonly CheckBox commentatorMute = new() { Text = "Mudo", AutoSize = true };
    private readonly CheckBox narratorMixMute = new() { Text = "Mudo no mix", AutoSize = true };
    private readonly CheckBox commentatorMixMute = new() { Text = "Mudo no mix", AutoSize = true };
    private readonly CheckBox remoteMixMute = new() { Text = "Mudo retorno", AutoSize = true };
    private readonly WaveFormat format = new(48000, 16, 1);

    private WaveInEvent? narratorCapture;
    private WaveInEvent? commentatorCapture;
    private WasapiLoopbackCapture? remoteReturnCapture;
    private MediaFoundationResampler? remoteReturnResampler;
    private BufferedWaveProvider? remoteSourceBuffer;
    private WaveOutEvent? narratorPlayer;
    private WaveOutEvent? commentatorPlayer;
    private WaveOutEvent? mixPlayer;
    private BufferedWaveProvider? narratorSolo;
    private BufferedWaveProvider? commentatorSolo;
    private BufferedWaveProvider? narratorMix;
    private BufferedWaveProvider? commentatorMix;
    private BufferedWaveProvider? remoteReturnMix;
    private VolumeSampleProvider? narratorSoloVolume;
    private VolumeSampleProvider? commentatorSoloVolume;
    private VolumeSampleProvider? narratorMixVolume;
    private VolumeSampleProvider? commentatorMixVolume;
    private VolumeSampleProvider? remoteMixVolume;

    public MainForm()
    {
        Text = "LLTV BRASIL — Audio Bridge";
        Width = 760;
        Height = 510;
        MinimumSize = new Size(680, 450);
        StartPosition = FormStartPosition.CenterScreen;
        BuildLayout();
        LoadDevices();
        narratorGain.ValueChanged += (_, _) => ApplyGains();
        commentatorGain.ValueChanged += (_, _) => ApplyGains();
        narratorMixGain.ValueChanged += (_, _) => ApplyGains();
        commentatorMixGain.ValueChanged += (_, _) => ApplyGains();
        narratorMute.CheckedChanged += (_, _) => ApplyGains();
        commentatorMute.CheckedChanged += (_, _) => ApplyGains();
        narratorMixMute.CheckedChanged += (_, _) => ApplyGains();
        commentatorMixMute.CheckedChanged += (_, _) => ApplyGains();
        remoteMixGain.ValueChanged += (_, _) => ApplyGains();
        remoteMixMute.CheckedChanged += (_, _) => ApplyGains();
        startButton.Click += (_, _) => StartBridge();
        stopButton.Click += (_, _) => StopBridge();
        FormClosing += (_, _) => StopBridge();
    }

    private static ComboBox NewCombo() => new() { DropDownStyle = ComboBoxStyle.DropDownList, Width = 490 };
    private static TrackBar NewGain() => new() { Minimum = 0, Maximum = 200, Value = 100, TickFrequency = 25, Width = 300, Height = 42 };
    private static Control MakeGainPanel(params Control[] controls)
    {
        var panel = new FlowLayoutPanel { AutoSize = true, WrapContents = false, FlowDirection = FlowDirection.LeftToRight };
        panel.Controls.AddRange(controls); return panel;
    }

    private void BuildLayout()
    {
        var root = new TableLayoutPanel { Dock = DockStyle.Fill, Padding = new Padding(18), ColumnCount = 2, RowCount = 12 };
        root.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 205));
        root.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
        Controls.Add(root);
        var heading = new Label { Text = "LLTV BRASIL | ÁUDIO REMOTO", AutoSize = true, Font = new Font("Segoe UI", 15, FontStyle.Bold) };
        root.Controls.Add(heading, 0, 0); root.SetColumnSpan(heading, 2);
        AddRow(root, 1, "Microfone do narrador", narratorInput);
        AddRow(root, 2, "Microfone do comentarista", commentatorInput);
        AddRow(root, 3, "Saída virtual — narrador", narratorOutput);
        AddRow(root, 4, "Saída virtual — comentarista", commentatorOutput);
        AddRow(root, 5, "Saída virtual — mix", mixOutput);
        AddRow(root, 6, "Retorno WebRTC (saída do navegador)", remoteReturnDevice);
        AddRow(root, 7, "Ganho narrador / solo", MakeGainPanel(narratorGain, narratorMute));
        AddRow(root, 8, "Ganho comentarista / solo", MakeGainPanel(commentatorGain, commentatorMute));
        AddRow(root, 9, "Ganho no mix", MakeGainPanel(narratorMixGain, narratorMixMute, commentatorMixGain, commentatorMixMute, remoteMixGain, remoteMixMute));
        var buttons = new FlowLayoutPanel { AutoSize = true, FlowDirection = FlowDirection.LeftToRight };
        buttons.Controls.Add(startButton); buttons.Controls.Add(stopButton);
        root.Controls.Add(buttons, 0, 10); root.SetColumnSpan(buttons, 2);
        root.Controls.Add(status, 0, 11); root.SetColumnSpan(status, 2);
    }

    private static void AddRow(TableLayoutPanel root, int row, string label, Control control)
    {
        root.RowStyles.Add(new RowStyle(SizeType.Absolute, 48));
        root.Controls.Add(new Label { Text = label, AutoSize = true, Anchor = AnchorStyles.Left }, 0, row);
        control.Anchor = AnchorStyles.Left | AnchorStyles.Right;
        root.Controls.Add(control, 1, row);
    }

    private void LoadDevices()
    {
        narratorInput.Items.Clear(); commentatorInput.Items.Clear();
        narratorOutput.Items.Clear(); commentatorOutput.Items.Clear(); mixOutput.Items.Clear();
        for (var i = 0; i < WaveIn.DeviceCount; i++)
        {
            var item = new DeviceChoice(i, WaveIn.GetCapabilities(i).ProductName);
            narratorInput.Items.Add(item); commentatorInput.Items.Add(item);
        }
        remoteReturnDevice.Items.Clear();
        using (var enumerator = new MMDeviceEnumerator())
        {
            foreach (var endpoint in enumerator.EnumerateAudioEndPoints(DataFlow.Render, DeviceState.Active))
                remoteReturnDevice.Items.Add(new EndpointChoice(endpoint.ID, endpoint.FriendlyName));
        }
        if (remoteReturnDevice.Items.Count > 0) remoteReturnDevice.SelectedIndex = 0;
        for (var i = 0; i < WaveOut.DeviceCount; i++)
        {
            var item = new DeviceChoice(i, WaveOut.GetCapabilities(i).ProductName);
            narratorOutput.Items.Add(item); commentatorOutput.Items.Add(item); mixOutput.Items.Add(item);
        }
        if (narratorInput.Items.Count > 0) narratorInput.SelectedIndex = 0;
        if (commentatorInput.Items.Count > 1) commentatorInput.SelectedIndex = 1; else if (commentatorInput.Items.Count > 0) commentatorInput.SelectedIndex = 0;
        if (narratorOutput.Items.Count > 0) narratorOutput.SelectedIndex = 0;
        if (commentatorOutput.Items.Count > 1) commentatorOutput.SelectedIndex = 1; else if (commentatorOutput.Items.Count > 0) commentatorOutput.SelectedIndex = 0;
        if (mixOutput.Items.Count > 2) mixOutput.SelectedIndex = 2; else if (mixOutput.Items.Count > 0) mixOutput.SelectedIndex = mixOutput.Items.Count - 1;
    }

    private void StartBridge()
    {
        try
        {
            if (narratorInput.SelectedItem is not DeviceChoice ni || commentatorInput.SelectedItem is not DeviceChoice ci ||
                narratorOutput.SelectedItem is not DeviceChoice no || commentatorOutput.SelectedItem is not DeviceChoice co ||
                mixOutput.SelectedItem is not DeviceChoice mo || remoteReturnDevice.SelectedItem is not EndpointChoice remoteEndpoint)
                throw new InvalidOperationException("Selecione os dois microfones e as três saídas de áudio.");
            if (new[] { no.Index, co.Index, mo.Index }.Distinct().Count() != 3)
                throw new InvalidOperationException("Escolha três saídas diferentes para manter narrador, comentarista e mix em canais separados.");

            narratorSolo = NewBuffer(); commentatorSolo = NewBuffer();
            narratorMix = NewBuffer(); commentatorMix = NewBuffer(); remoteReturnMix = NewBuffer();
            narratorSoloVolume = new VolumeSampleProvider(narratorSolo.ToSampleProvider());
            commentatorSoloVolume = new VolumeSampleProvider(commentatorSolo.ToSampleProvider());
            narratorMixVolume = new VolumeSampleProvider(narratorMix.ToSampleProvider());
            commentatorMixVolume = new VolumeSampleProvider(commentatorMix.ToSampleProvider());
            remoteMixVolume = new VolumeSampleProvider(remoteReturnMix.ToSampleProvider());
            narratorPlayer = NewPlayer(no.Index, narratorSoloVolume);
            commentatorPlayer = NewPlayer(co.Index, commentatorSoloVolume);
            var mixer = new MixingSampleProvider(new[] { narratorMixVolume, commentatorMixVolume, remoteMixVolume }) { ReadFully = true };
            mixPlayer = new WaveOutEvent { DeviceNumber = mo.Index, DesiredLatency = 120, NumberOfBuffers = 3 };
            mixPlayer.Init(new SampleToWaveProvider(mixer));
            narratorPlayer.Play(); commentatorPlayer.Play(); mixPlayer.Play();

            narratorCapture = NewCapture(ni.Index, (buffer, count) => { narratorSolo.AddSamples(buffer, 0, count); narratorMix.AddSamples(buffer, 0, count); });
            commentatorCapture = NewCapture(ci.Index, (buffer, count) => { commentatorSolo.AddSamples(buffer, 0, count); commentatorMix.AddSamples(buffer, 0, count); });
            StartRemoteReturnCapture(remoteEndpoint.Id);
            ApplyGains();
            narratorCapture.StartRecording(); commentatorCapture.StartRecording();
            startButton.Enabled = false; stopButton.Enabled = true;
            status.Text = "Áudio ativo: narrador, comentarista e mix (inclui retorno de áudio do navegador/WebRTC).";
        }
        catch (Exception ex) { StopBridge(); MessageBox.Show(ex.Message, "LLTV Audio Bridge", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
    }

    private BufferedWaveProvider NewBuffer() => new(format) { BufferDuration = TimeSpan.FromSeconds(5), DiscardOnBufferOverflow = true, ReadFully = true };
    private WaveOutEvent NewPlayer(int device, ISampleProvider source)
    {
        var player = new WaveOutEvent { DeviceNumber = device, DesiredLatency = 120, NumberOfBuffers = 3 };
        player.Init(new SampleToWaveProvider(source)); return player;
    }

    private void ApplyGains()
    {
        if (narratorSoloVolume is not null) narratorSoloVolume.Volume = narratorMute.Checked ? 0 : narratorGain.Value / 100f;
        if (commentatorSoloVolume is not null) commentatorSoloVolume.Volume = commentatorMute.Checked ? 0 : commentatorGain.Value / 100f;
        if (narratorMixVolume is not null) narratorMixVolume.Volume = narratorMixMute.Checked ? 0 : narratorMixGain.Value / 100f;
        if (commentatorMixVolume is not null) commentatorMixVolume.Volume = commentatorMixMute.Checked ? 0 : commentatorMixGain.Value / 100f;
        if (remoteMixVolume is not null) remoteMixVolume.Volume = remoteMixMute.Checked ? 0 : remoteMixGain.Value / 100f;
    }
    private WaveInEvent NewCapture(int device, Action<byte[], int> consume)
    {
        var capture = new WaveInEvent { DeviceNumber = device, WaveFormat = format, BufferMilliseconds = 20, NumberOfBuffers = 3 };
        capture.DataAvailable += (_, e) => consume(e.Buffer, e.BytesRecorded);
        capture.RecordingStopped += (_, e) => { if (e.Exception is not null) BeginInvoke(new Action(() => status.Text = "Falha de captura: " + e.Exception.Message)); };
        return capture;
    }

    private void StopBridge()
    {
        try { narratorCapture?.StopRecording(); } catch { }
        try { commentatorCapture?.StopRecording(); } catch { }
        try { remoteReturnCapture?.StopRecording(); } catch { }
        narratorCapture?.Dispose(); commentatorCapture?.Dispose();
        remoteReturnResampler?.Dispose(); remoteReturnCapture?.Dispose();
        remoteReturnResampler = null; remoteReturnCapture = null; remoteSourceBuffer = null;
        narratorPlayer?.Stop(); commentatorPlayer?.Stop(); mixPlayer?.Stop();
        narratorPlayer?.Dispose(); commentatorPlayer?.Dispose(); mixPlayer?.Dispose();
        narratorCapture = null; commentatorCapture = null; narratorPlayer = null; commentatorPlayer = null; mixPlayer = null;
        narratorSoloVolume = null; commentatorSoloVolume = null; narratorMixVolume = null; commentatorMixVolume = null; remoteMixVolume = null;
        startButton.Enabled = true; stopButton.Enabled = false;
        if (!IsDisposed) status.Text = "Audio Bridge parado.";
    }

    private void StartRemoteReturnCapture(string endpointId)
    {
        using var enumerator = new MMDeviceEnumerator();
        var endpoint = enumerator.GetDevice(endpointId);
        remoteReturnCapture = new WasapiLoopbackCapture(endpoint);
        remoteSourceBuffer = new BufferedWaveProvider(remoteReturnCapture.WaveFormat) { BufferDuration = TimeSpan.FromSeconds(3), DiscardOnBufferOverflow = true, ReadFully = true };
        remoteReturnResampler = new MediaFoundationResampler(remoteSourceBuffer, format) { ResamplerQuality = 60 };
        var buffer = new byte[format.AverageBytesPerSecond / 10];
        remoteReturnCapture.DataAvailable += (_, e) =>
        {
            try
            {
                remoteSourceBuffer?.AddSamples(e.Buffer, 0, e.BytesRecorded);
                int read;
                while ((read = remoteReturnResampler.Read(buffer, 0, buffer.Length)) > 0)
                    remoteReturnMix?.AddSamples(buffer, 0, read);
            }
            catch (ObjectDisposedException) { }
        };
        remoteReturnCapture.RecordingStopped += (_, e) =>
        {
            if (e.Exception is not null && !IsDisposed)
                BeginInvoke(new Action(() => status.Text = "Falha no retorno WebRTC: " + e.Exception.Message));
        };
        remoteReturnCapture.StartRecording();
    }

    private sealed record EndpointChoice(string Id, string Name)
    {
        public override string ToString() => Name;
    }

    private sealed record DeviceChoice(int Index, string Name)
    {
        public override string ToString() => $"{Index}: {Name}";
    }
}
