object AboutForm: TAboutForm
  Caption = 'About GameBoost 64'
  OnShow = FormShow
  object lblProduct: TLabel
    Top = 16
    Caption = 'GameBoost 64 v2.6'
  end
  object lblCopyright: TLabel
    Top = 36
    Caption = 'A practice target for lesson 32 (lena151).'
  end
  object lblStatus: TLabel
    Top = 66
    Caption = 'Unregistered version'
  end
  object lblRegisteredTo: TLabel
    Top = 86
    Caption = 'This copy is registered to:'
    Visible = False
  end
  object lblName: TLabel
    Top = 106
    Caption = ''
    Visible = False
  end
end
